// IDs de cliente OAuth do Google Cloud (todos no MESMO projeto, para o escopo drive.file
// enxergar as mesmas fichas em qualquer plataforma). Preencha o arquivo .env — ver .env.example.
const env = import.meta.env || {};

export const GOOGLE = {
  webClientId: env.VITE_GOOGLE_WEB_CLIENT_ID || '',
  iosClientId: env.VITE_GOOGLE_IOS_CLIENT_ID || '',
  desktopClientId: env.VITE_GOOGLE_DESKTOP_CLIENT_ID || '',
  // Cliente do tipo "App para computador": o Google não trata esse segredo como confidencial.
  desktopClientSecret: env.VITE_GOOGLE_DESKTOP_CLIENT_SECRET || '',
};

// drive.file: o app só enxerga os arquivos que ele mesmo criou no Drive da profissional.
export const SCOPES = ['openid', 'email', 'profile', 'https://www.googleapis.com/auth/drive.file'];
export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
