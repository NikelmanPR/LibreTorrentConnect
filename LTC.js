(function () {
    'use strict';

    var FLAG = '__LTC_REGISTERED__';
    var VERSION = '1.0.7';
    var EVENT_URL = 'http://127.0.0.1:17865/events';
    var COMPONENT = 'ltconnect';
    var POLL_INTERVAL = 1200;
    var STORAGE_KEY = 'ltc_movie_titles';

    if (window[FLAG]) return;

    var eventCursor = 0;
    var pollTimer = null;
    var pollInFlight = false;
    var pluginStartedAt = Date.now();
    var titleCache = {};

    try {
        titleCache = JSON.parse(
            localStorage.getItem(STORAGE_KEY) || '{}'
        ) || {};
    } catch (error) {
        titleCache = {};
    }

    function notify(message, type) {
        if (!window.Lampa || !Lampa.Noty) return;

        var colors = {
            success: '#2e7d32',
            duplicate: '#ff1493',
            error: '#b71c1c'
        };

        var color = colors[type] || colors.success;
        var observer;
        var timer;

        function paintNode(node) {
            node.style.setProperty(
                'background',
                color,
                'important'
            );

            node.style.setProperty(
                'background-color',
                color,
                'important'
            );

            node.style.setProperty(
                'background-image',
                'none',
                'important'
            );

            node.style.setProperty(
                'color',
                '#ffffff',
                'important'
            );
        }

        function paint() {
            var nodes = document.querySelectorAll(
                '.noty, .noty__item, .noty__text'
            );

            var found = false;

            for (var i = nodes.length - 1; i >= 0; i--) {
                var node = nodes[i];

                if (node.textContent.trim() !== message) {
                    continue;
                }

                paintNode(node);

                var parent = node.parentElement;

                while (parent) {
                    if (
                        parent.matches(
                            '.noty, .noty__item, .noty__text'
                        ) &&
                        parent.textContent.trim() === message
                    ) {
                        paintNode(parent);
                    } else {
                        break;
                    }

                    parent = parent.parentElement;
                }

                var children = node.querySelectorAll('*');

                for (var j = 0; j < children.length; j++) {
                    paintNode(children[j]);
                }

                found = true;
            }

            return found;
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

            paint();

            timer = setInterval(paint, 100);

            setTimeout(function () {
                if (observer) observer.disconnect();
                if (timer) clearInterval(timer);
            }, 3000);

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

    function parseMovieTitle(value) {
        var original = String(value || '').trim();

        if (!original) return '';

        var name = original;

        name = name.replace(/^.*\\/, '');

        name = name.replace(
            /\.(mkv|mp4|avi|mov|webm|torrent|m4v|ts)$/i,
            ''
        );

        name = name.replace(/[._]+/g, ' ');

        var yearMatch = name.match(
            /\((19\d{2}|20\d{2})\)/
        );

        if (!yearMatch) {
            yearMatch = name.match(
                /(?:^|\s)(19\d{2}|20\d{2})(?=\s|$)/
            );
        }

        var year = yearMatch ? yearMatch[1] : '';

        var episodeMatch = name.match(
            /\bS\d{1,2}(?:\s*E\d{1,3}(?:[-E]+\d{1,3})?)?\b/i
        );

        var episode = episodeMatch
            ? episodeMatch[0].toUpperCase()
            : '';

        if (yearMatch) {
            name = name.substring(0, yearMatch.index);
        }

        name = name.replace(
            /\s*\|.*$/,
            ''
        );

        name = name.replace(
            /(?:^|\s)(?:2160p|1080p|720p|480p|4K|UHD|BluRay|BDRip|BRRip|WEB[\s-]?(?:DL(?:Rip)?|Rip)|HDR10\+?|HDR|HEVC|x26[45])\b.*$/i,
            ''
        );

        name = name.replace(
            /\bS\d{1,2}(?:\s*E\d{1,3}(?:[-E]+\d{1,3})?)?\b/gi,
            ''
        );

        var parts = name.split(
            /\s*\/\s*|\s+\|\s+/
        );

        var russianParts = parts.filter(function (part) {
            var letters = part.match(/[А-Яа-яЁё]/g) || [];
            return letters.length >= 2;
        });

        if (russianParts.length) {
            name = russianParts[0];
        } else {
            name = parts[0] || name;
        }

        name = name.replace(
            /\s*\([^()]*[A-Za-z][^()]*\)\s*/g,
            function (part) {
                return /[А-Яа-яЁё]/.test(part)
                    ? part
                    : ' ';
            }
        );

        name = name.replace(
            /^[\s«»"'|/–—-]+|[\s«»"'|/–—-]+$/g,
            ''
        );

        name = name.replace(/\s+/g, ' ').trim();

        if (!name) {
            return original;
        }

        if (year) {
            name += ' (' + year + ')';
        }

        if (episode) {
            name += ' ' + episode;
        }

        return name;
    }

    function normalizeTitle(value) {
        return String(value || '')
            .toLowerCase()
            .replace(/ё/g, 'е')
            .replace(/[^a-zа-я0-9]+/g, '');
    }

    function getTitleKeys(value) {
        var raw = String(value || '').trim();

        if (!raw) return [];

        var keys = [];

        function add(value) {
            var key = normalizeTitle(value);

            if (
                key.length >= 3 &&
                keys.indexOf(key) === -1
            ) {
                keys.push(key);
            }
        }

        add(raw);
        add(cleanName(raw));
        add(parseMovieTitle(raw));

        return keys;
    }

    function saveTitleCache() {
        try {
            var keys = Object.keys(titleCache);

            keys.sort(function (a, b) {
                return (
                    titleCache[b].time || 0
                ) - (
                    titleCache[a].time || 0
                );
            });

            for (var i = 500; i < keys.length; i++) {
                delete titleCache[keys[i]];
            }

            localStorage.setItem(
                STORAGE_KEY,
                JSON.stringify(titleCache)
            );
        } catch (error) {}
    }

    function rememberTitle(originalTitle, sentTitle) {
        var display = parseMovieTitle(originalTitle);

        if (!display) return;

        var record = {
            title: display,
            time: Date.now()
        };

        var keys = getTitleKeys(originalTitle)
            .concat(getTitleKeys(sentTitle));

        keys.forEach(function (key) {
            titleCache[key] = record;
        });

        saveTitleCache();
    }

    function resolveTitle(value) {
        var raw = String(value || '').trim();

        var fallback = parseMovieTitle(raw);

        var keys = getTitleKeys(raw);

        for (var i = 0; i < keys.length; i++) {
            var record = titleCache[keys[i]];

            if (record && record.title) {
                if (
                    /[А-Яа-яЁё]{2,}/.test(record.title) ||
                    !/[А-Яа-яЁё]{2,}/.test(fallback)
                ) {
                    return record.title;
                }
            }
        }

        return fallback || raw || 'Фильм';
    }

    function quotedName(value) {
        return '«' + resolveTitle(value) + '»';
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
                    name + ' уже добавлен)',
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

        var originalTitle = getTitle(event.element);
        var title = cleanName(originalTitle);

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

                    rememberTitle(originalTitle, title);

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
