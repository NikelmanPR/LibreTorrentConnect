(function () {
    'use strict';

    var FLAG = '__LTC_REGISTERED__';
    var VERSION = '1.0.2';
    var EVENT_URL = 'http://127.0.0.1:17865/events';
    var COMPONENT = 'ltconnect';
    var POLL_INTERVAL = 1200;

    if (window[FLAG]) return;

    var eventCursor = 0;
    var firstPoll = true;
    var pollTimer = null;
    var pollInFlight = false;
    var pluginStartedAt = Date.now();

    function notify(message, type) {
        if (!window.Lampa || !Lampa.Noty || typeof Lampa.Noty.show !== 'function') return;
        try {
            Lampa.Noty.show(message);
            var nodes = document.querySelectorAll('.noty');
            var node = nodes[nodes.length - 1];
            if (node) {
                node.style.setProperty('background-color', type === 'error' ? '#b71c1c' : '#2e7d32', 'important');
                node.style.setProperty('color', '#ffffff', 'important');
            }
        } catch (error) {
            // Notifications must never interrupt torrent menu or event processing.
        }
    }

    function getMagnet(element) {
        if (!element) return '';
        if (element.MagnetUri) return String(element.MagnetUri);
        if (/^magnet:/i.test(element.Link || '')) return String(element.Link);
        if (element.torrent_hash) {
            return 'magnet:?xt=urn:btih:' + String(element.torrent_hash);
        }
        return '';
    }

    function getTitle(element) {
        if (!element) return '';
        return String(element.Title || element.title || element.name || element.path_human || '').trim();
    }

    function cleanName(value) {
        var name = String(value || '').trim();
        name = name.replace(/^.*[\\/]/, '');
        name = name.replace(/\.(mkv|mp4|avi|mov|webm|torrent|m4v|ts)$/i, '');
        name = name.replace(/[ ._-]+(?:2160p|1080p|720p|480p|UHD|BluRay|WEB[ ._-]?(?:DL|Rip)|HDR|HEVC|x26[45])(?:[ ._-].*)?$/i, '');
        return name.trim();
    }

    function handleEvent(item) {
        if (!item || !item.type) return;

        var name = cleanName(item.name) || 'Фильм';

        switch (item.type) {
            case 'started':
                notify('Загрузка ' + name + ' началась!', 'success');
                break;
            case 'added':
                notify(name + ' добавлен в фильмотеку!', 'success');
                break;
            case 'error':
                notify('Ошибка при загрузке!', 'error');
                break;
            case 'duplicate':
            case 'finished':
                // No user notification: duplicates and download completion alone
                // do not mean that the file has been moved into Movies.
                break;
        }
    }

    function pollEvents() {
        if (!window.fetch || pollInFlight) return;
        pollInFlight = true;

        fetch(EVENT_URL + '?after=' + eventCursor, {
            method: 'GET',
            cache: 'no-store'
        })
            .then(function (response) {
                if (!response.ok) throw new Error('HTTP ' + response.status);
                return response.json();
            })
            .then(function (data) {
                if (Number(data.latest || 0) < eventCursor) { eventCursor = 0; return; }
                var events = data && Array.isArray(data.events) ? data.events : [];

                events.forEach(function (item) {
                    var id = Number(item && item.id || 0);
                    var eventTime = Number(item && item.time || 0);
                    if (id > eventCursor && eventTime >= pluginStartedAt) {
                        handleEvent(item);
                    }
                    eventCursor = Math.max(eventCursor, id);
                });

                firstPoll = false;

                eventCursor = Math.max(eventCursor, Number(data.latest || 0));
            })
            .catch(function () {})
            .then(function () {
                pollInFlight = false;
            });
    }

    function addMenuAction(event) {
        if (!event || event.type !== 'onlong' || !event.menu || !event.element) return;
        if (typeof event.menu.push !== 'function' || event.__ltcAdded) return;

        var magnet = getMagnet(event.element);
        if (!magnet) return;

        event.__ltcAdded = true;
        var title = cleanName(getTitle(event.element));

        event.menu.push({
            title: 'Скачать в мою фильмотеку',
            onSelect: function () {
                try {
                    if (!window.AndroidJS || typeof window.AndroidJS.openTorrentLink !== 'function') {
                        notify('Ошибка при загрузке!', 'error');
                        return;
                    }

                    var result = window.AndroidJS.openTorrentLink(magnet, JSON.stringify({
                        title: title,
                        poster: 'LTC_AUTO_ADD'
                    }));

                    if (result === false) {
                        notify('Ошибка при загрузке!', 'error');
                    } else {
                        notify('Magnet ссылка отправлена...', 'success');
                    }
                } catch (error) {
                    notify('Ошибка при загрузке!', 'error');
                }
            }
        });
    }

    function registerSettings() {
        if (!window.Lampa || !Lampa.SettingsApi) return;

        Lampa.SettingsApi.addComponent({
            component: COMPONENT,
            name: 'LTConnect',
            icon: '<svg viewBox="0 0 24 24"><path d="M4 4h16v16H4z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 8h3v3H8zm5 0h3v3h-3zM8 13h3v3H8zm7 0h1v1h-1zm-2 2h2v2h-2z" fill="currentColor"/></svg>'
        });

        Lampa.SettingsApi.addParam({
            component: COMPONENT,
            param: {
                name: 'ltconnect_info',
                type: 'static',
                default: true
            },
            field: {
                name: 'LTConnect ' + VERSION,
                description: 
                    'Добавление и загрузка торрентов через LTConnect.' +
                    '<br><br>' +
                    '<b>Инструкция:</b><br>' +
                    '1. Установите LTConnect;<br>' +
                    '2. Откройте карточку → Смотреть → Торрент;<br>' +
                    '3. Выполните длительное нажатие на нужный торрент;<br>' +
                    '4. Выберите пункт «Скачать в мою фильмотеку»;<br>' +
                    '5. Файл будет загруужен и доступен в папке, выбранной в LTConnect.'
            }
        });
    }

    function start() {
        if (window[FLAG]) return;
        if (!window.Lampa || !Lampa.Listener || !Lampa.SettingsApi) return;

        try {
            registerSettings();
            Lampa.Listener.follow('torrent', addMenuAction);
            Lampa.Listener.follow('torrent_file', addMenuAction);

            pollEvents();
            if (!pollTimer) pollTimer = setInterval(pollEvents, POLL_INTERVAL);

            window[FLAG] = true;
            window.__LTC_VERSION__ = VERSION;
        } catch (error) {
            console.error('[LTConnect] Plugin registration failed', error);
        }
    }

    if (window.appready) {
        start();
    } else if (window.Lampa && Lampa.Listener && Lampa.Listener.follow) {
        Lampa.Listener.follow('app', function (event) {
            if (event && event.type === 'ready') start();
        });
    }
})();
