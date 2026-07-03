export type VimeoPlayerMode = 'signature' | 'complementary';

export type VimeoFields = {
  videoId: string;
  hash: string | null;
};

/** IDs Vimeo publics pour la démo locale (remplacés via le SaaS → Supabase). */
export const DEMO_VIMEO_IDS = {
  signature: '76979871',
  complementaryA: '22439234',
  complementaryB: '90509568',
} as const;

/** Extrait l'ID et le hash depuis un ID brut ou une URL Vimeo collée. */
export function parseVimeoFields(rawId: string, rawHash?: string | null): VimeoFields {
  let videoId = rawId.trim();
  let hash = rawHash?.trim() || null;

  if (/vimeo\.com/i.test(videoId) || !/^\d+$/.test(videoId)) {
    const parsed = parseVimeoUrl(videoId);
    if (parsed) {
      videoId = parsed.videoId;
      hash = hash || parsed.hash;
    }
  }

  videoId = videoId.replace(/\?.*$/, '').replace(/\/$/, '');

  return { videoId, hash: hash || null };
}

function parseVimeoUrl(input: string): VimeoFields | null {
  try {
    const url = input.startsWith('http') ? input : `https://${input}`;
    const parsed = new URL(url);

    if (parsed.hostname.includes('player.vimeo.com')) {
      const match = parsed.pathname.match(/\/video\/(\d+)/);
      if (!match) return null;
      return {
        videoId: match[1],
        hash: parsed.searchParams.get('h'),
      };
    }

    const parts = parsed.pathname.split('/').filter(Boolean);
    const numeric = parts.find((part) => /^\d+$/.test(part));
    if (!numeric) return null;

    let extractedHash = parsed.searchParams.get('h');
    if (!extractedHash) {
      const idIndex = parts.indexOf(numeric);
      const next = parts[idIndex + 1];
      if (next && !/^\d+$/.test(next)) {
        extractedHash = next;
      }
    }

    return { videoId: numeric, hash: extractedHash };
  } catch {
    return null;
  }
}

export function buildVimeoEmbedUrl(options: {
  videoId: string;
  hash?: string;
  mode: VimeoPlayerMode;
}): string {
  const vimeo = parseVimeoFields(options.videoId, options.hash);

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

  if (vimeo.hash) params.set('h', vimeo.hash);

  return `https://player.vimeo.com/video/${vimeo.videoId}?${params.toString()}`;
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
