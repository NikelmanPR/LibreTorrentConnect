(function () {
    'use strict';

    var timer = setInterval(function () {
        if (window.Lampa && Lampa.Noty) {
            clearInterval(timer);
            Lampa.Noty.show('LTC-Diag 1.1 активирован!');
            console.log('LTC_DIAG_READY_1.1');
        }
    }, 500);
})();
