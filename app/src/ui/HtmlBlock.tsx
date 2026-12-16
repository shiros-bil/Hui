// Card text with HTML/CSS/JS (descriptions, greetings, creator notes) rendered inline, sized to its content.
import React, { useMemo, useState } from 'react';
import { Linking, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { useStore } from '../state/store';
import { needsFrame, renderFrameHtml, renderMarkdown } from '../core/markdown';
import { blockDoc } from './chatHtml';
import { alert } from './Dialog';
import { RichText } from './RichText';
import { useTheme } from './kit';

const NONCE = Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
const WV = WebView as any;

/** Text that contains HTML tags (worth a web view instead of plain text). */
export const hasHtml = (s: string) => /<\/?[a-z][\w-]*(\s[^>]*)?>/i.test(s);

export function HtmlBlock({ children, color, size = 15, maxHeight, style }: { children: string; color?: string; size?: number; maxHeight?: number; style?: any }) {
  const { c } = useTheme();
  const allowHtml = useStore((s) => s.settings.allowHtml);
  const allowScripts = useStore((s) => s.settings.allowScripts);
  const [h, setH] = useState(0);
  const doc = useMemo(() => {
    const frame = allowHtml && needsFrame(children) ? renderFrameHtml(children, allowScripts) : undefined;
    return blockDoc(c, size / 15, NONCE, color ?? c.text, { html: frame ? '' : renderMarkdown(children, allowHtml), frame });
  }, [children, allowHtml, allowScripts, c, color, size]);

  if (!allowHtml || (!hasHtml(children) && !/\[[^\]]+\]\(https?:/i.test(children))) return <RichText color={color} size={size} selectable style={style}>{children}</RichText>;
  return (
    <View style={[{ height: maxHeight ? Math.min(h || 40, maxHeight) : h || 40, overflow: 'hidden' }, style]}>
      <WV
        source={{ html: doc, baseUrl: 'about:blank' }}
        originWhitelist={['about:blank']}
        style={{ backgroundColor: 'transparent', flex: 1 }}
        scrollEnabled={false}
        javaScriptEnabled
        domStorageEnabled={false}
        allowFileAccess={false}
        mixedContentMode="never"
        mediaPlaybackRequiresUserAction={false}
        allowsInlineMediaPlayback
        allowsFullscreenVideo
        setSupportMultipleWindows={false}
        onShouldStartLoadWithRequest={(r: { url: string }) => r.url === 'about:blank' || r.url.startsWith('data:') || r.url === 'about:srcdoc'}
        onMessage={(e: any) => {
          let d: any;
          try { d = JSON.parse(e.nativeEvent.data); } catch { return; }
          if (d?.t !== NONCE) return;
          if (d.type === 'h') setH(Math.max(1, Math.min(20000, +d.h || 0)));
          if (d.type === 'link') { const u = String(d.href || ''); if (/^https?:/i.test(u)) alert('Открыть ссылку?', u, [{ text: 'Отмена', style: 'cancel' }, { text: 'Открыть', onPress: () => Linking.openURL(u) }]); }
        }}
      />
    </View>
  );
}
