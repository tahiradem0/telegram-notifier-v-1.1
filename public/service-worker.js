self.addEventListener('push', function (event) {
    const data = event.data.json();
    console.log('Push received:', data);

    const title = data.title || 'New Match Found!';
    const options = {
        body: data.body || data.message || 'A keyword match was detected.', // data.message was old format
        icon: 'https://cdn-icons-png.flaticon.com/512/2111/2111646.png',
        badge: 'https://cdn-icons-png.flaticon.com/512/2111/2111646.png',
        data: {
            url: data.url || '/'
        }
    };

    event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', function (event) {
    event.notification.close();
    const urlToOpen = event.notification.data.url || '/';

    event.waitUntil(
        clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (windowClients) {
            // Check if there is already a window/tab open with the target URL
            for (let i = 0; i < windowClients.length; i++) {
                const client = windowClients[i];
                if (client.url === urlToOpen && 'focus' in client) {
                    return client.focus();
                }
            }
            // If not, open a new window
            if (clients.openWindow) {
                return clients.openWindow(urlToOpen);
            }
        })
    );
});
