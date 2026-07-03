import React, { forwardRef, useImperativeHandle, useMemo, useRef } from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import { buildVimeoEmbedUrl, buildVimeoPlayerHtml, parseVimeoFields, VimeoPlayerMode } from '../../lib/vimeo';

export type VimeoPlayerHandle = {
  play: () => void;
  pause: () => void;
};

type Props = {
  videoId: string;
  hash?: string;
  mode: VimeoPlayerMode;
  /** direct = lecteur Vimeo natif (fiable sur mobile). interactive = API Vimeo pour la progression. */
  presentation?: 'direct' | 'interactive';
  style?: ViewStyle;
  onReady?: () => void;
  onProgress?: (position: number, duration: number) => void;
  onPlayingChange?: (playing: boolean) => void;
  onComplete?: () => void;
};

export const VimeoPlayer = forwardRef<VimeoPlayerHandle, Props>(function VimeoPlayer(
  {
    videoId,
    hash,
    mode,
    presentation = 'interactive',
    style,
    onReady,
    onProgress,
    onPlayingChange,
    onComplete,
  },
  ref
) {
  const webRef = useRef<WebView>(null);
  const vimeo = useMemo(() => parseVimeoFields(videoId, hash), [videoId, hash]);
  const embedUrl = useMemo(
    () => buildVimeoEmbedUrl({ videoId: vimeo.videoId, hash: vimeo.hash ?? undefined, mode }),
    [vimeo.videoId, vimeo.hash, mode]
  );

  const html = useMemo(
    () =>
      buildVimeoPlayerHtml({
        videoId: vimeo.videoId,
        hash: vimeo.hash ?? undefined,
        mode,
      }),
    [vimeo.videoId, vimeo.hash, mode]
  );

  useImperativeHandle(ref, () => ({
    play: () => webRef.current?.injectJavaScript('window.playerPlay && window.playerPlay(); true;'),
    pause: () => webRef.current?.injectJavaScript('window.playerPause && window.playerPause(); true;'),
  }));

  const handleMessage = (event: WebViewMessageEvent) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.type === 'ready') onReady?.();
      if (data.type === 'timeupdate') onProgress?.(data.seconds ?? 0, data.duration ?? 0);
      if (data.type === 'playing') onPlayingChange?.(Boolean(data.playing));
      if (data.type === 'ended') onComplete?.();
    } catch {
      // ignore malformed messages
    }
  };

  if (!vimeo.videoId) {
    return <View style={[styles.empty, style]} />;
  }

  const webViewProps =
    presentation === 'direct'
      ? {
          source: { uri: embedUrl },
          onLoadEnd: () => onReady?.(),
        }
      : {
          source: { html, baseUrl: 'https://player.vimeo.com' },
          onMessage: handleMessage,
        };

  return (
    <WebView
      ref={webRef}
      {...webViewProps}
      style={[styles.webview, style]}
      allowsInlineMediaPlayback
      allowsFullscreenVideo
      mediaPlaybackRequiresUserAction={false}
      javaScriptEnabled
      domStorageEnabled
      scrollEnabled={false}
      bounces={false}
      originWhitelist={['*']}
      setSupportMultipleWindows={false}
    />
  );
});

const styles = StyleSheet.create({
  webview: { backgroundColor: '#000' },
  empty: { backgroundColor: '#000' },
});
