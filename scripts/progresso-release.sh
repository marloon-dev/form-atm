#!/usr/bin/env bash
# Acompanha a compilação de um release no terminal, com barras de progresso por etapa.
# Uso: bash scripts/progresso-release.sh [id-da-execução]
# Sem id, acompanha a execução mais recente do workflow de release.
# O percentual é estimado pelo tempo que cada etapa levou no último release que deu certo.
set -euo pipefail
REPO="marloon-dev/form-atm"
WF="release.yml"

RUN="${1:-$(gh run list --repo "$REPO" --workflow "$WF" --limit 1 --json databaseId --jq '.[0].databaseId')}"
# Duração (s) de cada etapa no último release concluído com sucesso.
REF="$(gh run list --repo "$REPO" --workflow "$WF" --status success --limit 5 --json databaseId --jq "[.[] | select(.databaseId != $RUN)][0].databaseId")"
TIPICO=""
if [ -n "$REF" ] && [ "$REF" != "null" ]; then
  TIPICO="$(gh api "repos/$REPO/actions/runs/$REF/jobs" --jq '.jobs[] | select(.conclusion=="success") | [.name, ((.completed_at|fromdate) - (.started_at|fromdate))] | @tsv')"
fi
tipico() { # duração típica (s) de uma etapa; $2 = padrão
  local v; v="$(printf '%s\n' "$TIPICO" | awk -F'\t' -v n="$1" '$1 == n { print $2; exit }')"
  echo "${v:-$2}"
}

VERDE=$'\e[32m'; AMARELO=$'\e[33m'; VERMELHO=$'\e[31m'; CINZA=$'\e[90m'; NEGRITO=$'\e[1m'; FIM=$'\e[0m'
barra() { # $1 = 0..100, $2 = cor
  local p=$1 larg=30 cheio=$(( $1 * 30 / 100 )) s=""
  for ((i = 0; i < larg; i++)); do if (( i < cheio )); then s+="█"; else s+="░"; fi; done
  printf "%s%s%s %3d%%" "$2" "$s" "$FIM" "$p"
}
nome_curto() {
  case "$1" in
    create-release) echo "Criar rascunho" ;;
    web) echo "Navegador (web)" ;;
    android) echo "Android" ;;
    *macos*) echo "Mac" ;;
    *windows*) echo "Windows" ;;
    *ubuntu*) echo "Linux" ;;
    verificacao) echo "Somas e atestado" ;;
    *) echo "$1" ;;
  esac
}

tput civis 2>/dev/null || true
trap 'tput cnorm 2>/dev/null || true; echo' EXIT
while true; do
  agora=$(date +%s)
  dados="$(gh api "repos/$REPO/actions/runs/$RUN/jobs" --jq '.jobs[] | [.name, .status, (.conclusion // "-"), (.started_at // "-"), (.completed_at // "-")] | join("|")')"
  info="$(gh run view "$RUN" --repo "$REPO" --json status,conclusion,headBranch --jq '[.status, (if .conclusion == "" then "-" else (.conclusion // "-") end), .headBranch] | join("|")')"
  IFS='|' read -r st_run conc_run tag <<<"$info"

  linhas=(); soma=0; n=0
  temos_verif=0
  while IFS='|' read -r nome st conc ini fimj; do
    [ -z "$nome" ] && continue
    [ "$nome" = "verificacao" ] && temos_verif=1
    tip="$(tipico "$nome" 600)"
    if [ "$st" = "completed" ]; then
      p=100
      if [ "$conc" = "success" ]; then cor=$VERDE; marca="✓"; else cor=$VERMELHO; marca="✗ $conc"; fi
    elif [ "$ini" != "-" ] && [ "$st" = "in_progress" ]; then
      dec=$(( agora - $(date -j -u -f "%Y-%m-%dT%H:%M:%SZ" "$ini" +%s 2>/dev/null || date -d "$ini" +%s) ))
      p=$(( dec * 100 / (tip > 0 ? tip : 600) )); (( p > 97 )) && p=97
      cor=$AMARELO; marca="$(( dec / 60 ))min$(printf '%02d' $(( dec % 60 )))s"
    else
      p=0; cor=$CINZA; marca="na fila"
    fi
    soma=$(( soma + p * tip )); n=$(( n + tip ))
    linhas+=("$(printf "  %-18s %s  %s" "$(nome_curto "$nome")" "$(barra "$p" "$cor")" "$marca")")
  done <<<"$dados"
  # A etapa final só aparece quando as outras terminam: conta ela como 0% até lá.
  if (( temos_verif == 0 )); then
    tip="$(tipico verificacao 90)"; n=$(( n + tip ))
    linhas+=("$(printf "  %-18s %s  %s" "Somas e atestado" "$(barra 0 "$CINZA")" "espera as outras")")
  fi
  total=$(( n > 0 ? soma / n : 0 ))
  [ "$st_run" = "completed" ] && total=100

  clear
  printf "%sForm ATM — compilação do release %s%s   %s(atualiza a cada 10 s · Ctrl+C sai)%s\n\n" "$NEGRITO" "$tag" "$FIM" "$CINZA" "$FIM"
  printf "  %-18s %s\n\n" "TOTAL" "$(barra "$total" "$NEGRITO$VERDE")"
  printf "%s\n" "${linhas[@]}"
  echo
  if [ "$st_run" = "completed" ]; then
    if [ "$conc_run" = "success" ]; then
      arquivos=$(gh release view "$tag" --repo "$REPO" --json assets --jq '.assets | length' 2>/dev/null || echo "?")
      printf "  %sTerminou com sucesso.%s Rascunho com %s arquivos. Pode publicar (marque “Set as the latest release”).\n" "$VERDE$NEGRITO" "$FIM" "$arquivos"
      printf '\a'
    else
      printf "  %sTerminou com erro (%s).%s Veja: https://github.com/%s/actions/runs/%s\n" "$VERMELHO$NEGRITO" "$conc_run" "$FIM" "$REPO" "$RUN"
    fi
    break
  fi
  printf "  %sEstimativa pelo tempo de cada etapa no último release.%s\n" "$CINZA" "$FIM"
  sleep 10
done
