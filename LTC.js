(function () {
    'use strict';

    var FLAG = '__LTC_REGISTERED__';
    var VERSION = '1.0.5';
    var EVENT_URL = 'http://127.0.0.1:17865/events';
    var COMPONENT = 'ltconnect';
    var POLL_INTERVAL = 1200;

    if (window[FLAG]) return;

    var eventCursor = 0;
    var pollTimer = null;
    var pollInFlight = false;
    var pluginStartedAt = Date.now();

    function notify(message, type) {
        if (!window.Lampa || !Lampa.Noty) return;

        var colors = {
            success: '#2e7d32',
            duplicate: '#e91e63',
            error: '#b71c1c'
        };

        var color = colors[type] || colors.success;
        var observer;
        var timer;

        function paint() {
            var nodes = document.querySelectorAll(
                '.noty, .noty__item, .noty__text'
            );

            for (var i = nodes.length - 1; i >= 0; i--) {
                var node = nodes[i];
                var content = node.textContent.trim();

                if (content !== message) continue;

                var target = node.closest(
                    '.noty__item, .noty'
                ) || node;

                target.style.setProperty(
                    'background',
                    color,
                    'important'
                );

                target.style.setProperty(
                    'background-color',
                    color,
                    'important'
                );

                target.style.setProperty(
                    'color',
                    '#ffffff',
                    'important'
                );

                node.style.setProperty(
                    'color',
                    '#ffffff',
                    'important'
                );

                if (observer) observer.disconnect();
                if (timer) clearInterval(timer);

                return true;
            }

            return false;
        }

        try {
            if (window.MutationObserver && document.body) {
                observer = new MutationObserver(paint);

                observer.observe(document.body, {
                    childList: true,
                    subtree: true,
                    characterData: true
                });
            }

            Lampa.Noty.show(message);

            if (!paint()) {
                timer = setInterval(paint, 50);
            }

            setTimeout(function () {
                if (observer) observer.disconnect();
                if (timer) clearInterval(timer);
            }, 2000);

        } catch (error) {
            if (observer) observer.disconnect();
            if (timer) clearInterval(timer);
        }
    }

    function getMagnet(element) {
        if (!element) return '';

        if (element.MagnetUri) {
            return String(element.MagnetUri);
        }

        if (/^magnet:/i.test(element.Link || '')) {
            return String(element.Link);
        }

        if (element.torrent_hash) {
            return 'magnet:?xt=urn:btih:' +
                String(element.torrent_hash);
        }

        return '';
    }

    function getTitle(element) {
        if (!element) return '';

        return String(
            element.Title ||
            element.title ||
            element.name ||
            element.path_human ||
            ''
        ).trim();
    }

    function cleanName(value) {
        var name = String(value || '').trim();

        name = name.replace(/^.*[\\/]/, '');

        name = name.replace(
            /\.(mkv|mp4|avi|mov|webm|torrent|m4v|ts)$/i,
            ''
        );

        name = name.replace(
            /[ ._-]+(?:2160p|1080p|720p|480p|UHD|BluRay|WEB[ ._-]?(?:DL|Rip)|HDR|HEVC|x26[45])(?:[ ._-].*)?$/i,
            ''
        );

        return name.trim();
    }

    function displayName(value) {
        var original = String(value || '').trim();
        var name = original;

        name = name.replace(/^.*\\/, '');

        name = name.replace(
            /\.(mkv|mp4|avi|mov|webm|torrent|m4v|ts)$/i,
            ''
        );

        name = name.replace(/[._]+/g, ' ');

        var episode = name.match(
            /\bS\d{1,2}(?:\s*E\d{1,3}(?:[-E]+\d{1,3})?)?\b/i
        );

        name = name.replace(
            /[ ._-]+(?:2160p|1080p|720p|480p|4K|UHD|BluRay|BDRip|BRRip|WEB[ ._-]?(?:DL|Rip)|HDR|HEVC|x26[45])(?:[ ._-].*)?$/i,
            ''
        );

        name = name.replace(
            /\s*[\[(]?(?:19|20)\d{2}[\])]?(?=\s|$)/g,
            ' '
        );

        name = name.replace(
            /\bS\d{1,2}(?:\s*E\d{1,3}(?:[-E]+\d{1,3})?)?\b/gi,
            ' '
        );

        name = name.replace(
            /(?:^|[\s\[(])(?:RUS|ENG|UKR|DUB|MVO|DVO|AVO|P|Р|Л|Д)(?=$|[\s\])])/gi,
            ' '
        );

        name = name.replace(
            /\([^()]*\)|\[[^\[\]]*\]/g,
            function (part) {
                return /[А-Яа-яЁё]{2,}/.test(part)
                    ? part
                    : ' ';
            }
        );

        name = name.replace(/\s+/g, ' ').trim();

        var russianParts = name.match(
            /[А-Яа-яЁё][А-Яа-яЁё0-9\s:!?.,«»"'–—-]*/g
        ) || [];

        russianParts = russianParts.map(function (part) {
            return part.replace(
                /^[\s«»"'.,:;|/–—-]+|[\s«»"'.,:;|/–—-]+$/g,
                ''
            ).trim();
        });

        russianParts = russianParts.filter(function (part) {
            var letters = part.match(/[А-Яа-яЁё]/g) || [];
            return letters.length >= 2;
        });

        russianParts.sort(function (a, b) {
            var aLetters = (a.match(/[А-Яа-яЁё]/g) || []).length;
            var bLetters = (b.match(/[А-Яа-яЁё]/g) || []).length;

            return bLetters - aLetters;
        });

        if (russianParts.length > 0) {
            name = russianParts[0];
        }

        name = name.replace(
            /^[\s«»"'.,:;|/–—-]+|[\s«»"'.,:;|/–—-]+$/g,
            ''
        );

        name = name.replace(/\s+/g, ' ').trim();

        if (!name) {
            name = cleanName(original) || 'Фильм';
        }

        if (episode) {
            name += ' ' + episode[0].toUpperCase();
        }

        return name;
    }

    function quotedName(value) {
        return '«' + displayName(value) + '»';
    }

    function handleEvent(item) {
        if (!item || !item.type) return;

        var name = quotedName(item.name);

        switch (item.type) {
            case 'started':
                notify(
                    'Загрузка ' + name + ' началась!',
                    'success'
                );
                break;

            case 'duplicate':
                notify(
                    name + ' уже скачивается...',
                    'duplicate'
                );
                break;

            case 'added':
                notify(
                    name + ' добавлен в фильмотеку!',
                    'success'
                );
                break;

            case 'error':
                notify(
                    'Ошибка при загрузке!',
                    'error'
                );
                break;

            case 'finished':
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
                if (!response.ok) {
                    throw new Error('HTTP ' + response.status);
                }

                return response.json();
            })
            .then(function (data) {
                if (Number(data.latest || 0) < eventCursor) {
                    eventCursor = 0;
                    return;
                }

                var events = data && Array.isArray(data.events)
                    ? data.events
                    : [];

                events.forEach(function (item) {
                    var id = Number(item && item.id || 0);
                    var eventTime = Number(item && item.time || 0);

                    if (
                        id > eventCursor &&
                        eventTime >= pluginStartedAt
                    ) {
                        handleEvent(item);
                    }

                    eventCursor = Math.max(eventCursor, id);
                });

                eventCursor = Math.max(
                    eventCursor,
                    Number(data.latest || 0)
                );
            })
            .catch(function () {})
            .then(function () {
                pollInFlight = false;
            });
    }

    function addMenuAction(event) {
        if (
            !event ||
            event.type !== 'onlong' ||
            !event.menu ||
            !event.element
        ) return;

        if (
            typeof event.menu.push !== 'function' ||
            event.__ltcAdded
        ) return;

        var magnet = getMagnet(event.element);

        if (!magnet) return;

        event.__ltcAdded = true;

        var title = cleanName(getTitle(event.element));

        event.menu.push({
            title: 'Скачать в мою фильмотеку',

            onSelect: function () {
                try {
                    if (
                        !window.AndroidJS ||
                        typeof window.AndroidJS.openTorrentLink !== 'function'
                    ) {
                        notify(
                            'Ошибка при загрузке!',
                            'error'
                        );

                        return;
                    }

                    var result = window.AndroidJS.openTorrentLink(
                        magnet,
                        JSON.stringify({
                            title: title,
                            poster: 'LTC_AUTO_ADD'
                        })
                    );

                    if (result === false) {
                        notify(
                            'Ошибка при загрузке!',
                            'error'
                        );
                    } else {
                        notify(
                            'Magnet ссылка отправлена...',
                            'success'
                        );
                    }
                } catch (error) {
                    notify(
                        'Ошибка при загрузке!',
                        'error'
                    );
                }
            }
        });
    }

    function registerSettings() {
        if (!window.Lampa || !Lampa.SettingsApi) return;

        Lampa.SettingsApi.addComponent({
            component: COMPONENT,
            name: 'LTConnect',
            icon: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/></svg>'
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
                    '5. Файл будет загружен и доступен в папке, выбранной в LTConnect.'
            }
        });
    }

    function start() {
        if (window[FLAG]) return;

        if (
            !window.Lampa ||
            !Lampa.Listener ||
            !Lampa.SettingsApi
        ) return;

        try {
            registerSettings();

            Lampa.Listener.follow(
                'torrent',
                addMenuAction
            );

            Lampa.Listener.follow(
                'torrent_file',
                addMenuAction
            );

            pollEvents();

            if (!pollTimer) {
                pollTimer = setInterval(
                    pollEvents,
                    POLL_INTERVAL
                );
            }

            window[FLAG] = true;
            window.__LTC_VERSION__ = VERSION;

        } catch (error) {
            console.error(
                '[LTConnect] Plugin registration failed',
                error
            );
        }
    }

    if (window.appready) {
        start();
    } else if (
        window.Lampa &&
        Lampa.Listener &&
        Lampa.Listener.follow
    ) {
        Lampa.Listener.follow('app', function (event) {
            if (event && event.type === 'ready') {
                start();
            }
        });
    }
})();
