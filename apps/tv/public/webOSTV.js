// Offline development fallback. The IPK build uses LG's SDK when installed.
// Expose only the native Back operation on webOS. Desktop Back stays in-app.
(function (host) {
  "use strict";
  if (host.webOS || !host.PalmSystem) return;
  host.webOS = {
    platformBack: function () {
      if (typeof host.PalmSystem.platformBack === 'function') host.PalmSystem.platformBack();
    }
  };
})(window);
