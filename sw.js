// Нужен только для того, чтобы сайт можно было установить на главный экран.
// Ничего не кэширует: всегда загружается свежая версия сайта.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
