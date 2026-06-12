import React, { forwardRef, useImperativeHandle, useMemo, useRef } from 'react';
import { StyleSheet, ViewStyle } from 'react-native';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import { buildVimeoPlayerHtml, VimeoPlayerMode } from '../../lib/vimeo';

export type VimeoPlayerHandle = {
  play: () => void;
  pause: () => void;
};

type Props = {
  videoId: string;
  hash?: string;
  mode: VimeoPlayerMode;
  style?: ViewStyle;
  onReady?: () => void;
  onProgress?: (position: number, duration: number) => void;
  onPlayingChange?: (playing: boolean) => void;
  onComplete?: () => void;
};

export const VimeoPlayer = forwardRef<VimeoPlayerHandle, Props>(function VimeoPlayer(
  { videoId, hash, mode, style, onReady, onProgress, onPlayingChange, onComplete },
  ref
) {
  const webRef = useRef<WebView>(null);

  const html = useMemo(
    () => buildVimeoPlayerHtml({ videoId, hash, mode }),
    [videoId, hash, mode]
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

  return (
    <WebView
      ref={webRef}
      source={{ html }}
      style={[styles.webview, style]}
      onMessage={handleMessage}
      allowsInlineMediaPlayback
      mediaPlaybackRequiresUserAction={false}
      javaScriptEnabled
      scrollEnabled={false}
      bounces={false}
      originWhitelist={['*']}
    />
  );
});

const styles = StyleSheet.create({
  webview: { flex: 1, backgroundColor: '#000' },
});
