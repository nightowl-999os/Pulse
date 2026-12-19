import React from 'react';
import { Linking } from 'react-native';
import Txt from './Txt';
import { splitMentions } from '../lib/mentions';
import { colors } from '../theme';

// Web links: https://…, http://… and www.…
const LINK = /((?:https?:\/\/|www\.)[^\s<>"']+[^\s<>"'.,!?;:)\]}])/gi;

function splitLinks(text) {
  const out = [];
  let last = 0;
  for (const m of text.matchAll(LINK)) {
    if (m.index > last) out.push({ text: text.slice(last, m.index) });
    out.push({ text: m[0], url: /^https?:\/\//i.test(m[0]) ? m[0] : `https://${m[0]}` });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}

const openLink = (url) => Linking.openURL(url).catch(() => {});

// Text where @usernames are highlighted (and tappable when known), and links open in the browser.
// known: lowercase usernames that are real people here (others stay plain).
export default function MentionText({ children, known, mine, onPressMention, highlight, ...rest }) {
  const text = String(children ?? '');
  const hasAt = text.includes('@');
  const hasLink = /https?:\/\/|www\./i.test(text);
  if (!hasAt && !hasLink) return <Txt {...rest}>{text}</Txt>;

  const linkColor = mine ? '#FFFFFF' : colors.accent;
  const pieces = [];
  splitLinks(text).forEach((chunk, ci) => {
    if (chunk.url) {
      pieces.push(
        <Txt
          key={`l${ci}`}
          size={rest.size}
          color={linkColor}
          style={{ textDecorationLine: 'underline' }}
          onPress={() => openLink(chunk.url)}
          accessibilityRole="link"
        >
          {chunk.text}
        </Txt>
      );
      return;
    }
    if (!chunk.text.includes('@')) {
      pieces.push(chunk.text);
      return;
    }
    splitMentions(chunk.text).forEach((p, i) => {
      pieces.push(
        p.handle && (!known || known.has(p.handle)) ? (
          <Txt
            key={`m${ci}-${i}`}
            weight="bold"
            size={rest.size}
            color={highlight ?? (mine ? '#FFFFFF' : colors.accent)}
            style={mine ? { textDecorationLine: 'underline' } : null}
            onPress={onPressMention ? () => onPressMention(p.handle) : undefined}
            accessibilityRole={onPressMention ? 'link' : undefined}
          >
            {p.text}
          </Txt>
        ) : (
          p.text
        )
      );
    });
  });
  return <Txt {...rest}>{pieces}</Txt>;
}
