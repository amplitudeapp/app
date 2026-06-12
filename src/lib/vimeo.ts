export type VimeoPlayerMode = 'signature' | 'complementary';

/** IDs Vimeo publics pour la démo locale (remplacés via le SaaS → Supabase). */
export const DEMO_VIMEO_IDS = {
  signature: '76979871',
  complementaryA: '22439234',
  complementaryB: '90509568',
} as const;

export function buildVimeoEmbedUrl(options: {
  videoId: string;
  hash?: string;
  mode: VimeoPlayerMode;
}): string {
  const params = new URLSearchParams({
    autoplay: '0',
    title: '0',
    byline: '0',
    portrait: '0',
    pip: '0',
    playsinline: '1',
  });

  if (options.mode === 'signature') {
    params.set('controls', '1');
  } else {
    params.set('controls', '0');
  }

  if (options.hash) params.set('h', options.hash);

  return `https://player.vimeo.com/video/${options.videoId}?${params.toString()}`;
}

export function buildVimeoPlayerHtml(options: {
  videoId: string;
  hash?: string;
  mode: VimeoPlayerMode;
}): string {
  const embedUrl = buildVimeoEmbedUrl(options);

  return `<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    html, body { width: 100%; height: 100%; background: #000; overflow: hidden; }
    iframe { width: 100%; height: 100%; border: 0; }
  </style>
  <script src="https://player.vimeo.com/api/player.js"></script>
</head>
<body>
  <iframe
    id="vimeo"
    src="${embedUrl}"
    allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
    allowfullscreen
  ></iframe>
  <script>
    var iframe = document.getElementById('vimeo');
    var player = new Vimeo.Player(iframe);

    player.ready().then(function () {
      return player.getDuration().then(function (duration) {
        window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'ready', duration: duration }));
      });
    });

    player.on('timeupdate', function (data) {
      player.getDuration().then(function (duration) {
        window.ReactNativeWebView.postMessage(JSON.stringify({
          type: 'timeupdate',
          seconds: data.seconds,
          duration: duration,
          playing: data.seconds > 0
        }));
      });
    });

    player.on('play', function () {
      window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'playing', playing: true }));
    });

    player.on('pause', function () {
      window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'playing', playing: false }));
    });

    player.on('ended', function () {
      window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'ended' }));
    });

    window.playerPlay = function () { player.play(); };
    window.playerPause = function () { player.pause(); };
  </script>
</body>
</html>`;
}
