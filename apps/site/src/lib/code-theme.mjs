/**
 * Code in four inks, like the rest of the site: bold ink for keywords, blue for
 * strings, red for numbers and literals, gray for comments. Everything else is
 * body text. Colors match site.css.
 */

/** @param {'light' | 'dark'} type @param {{ text: string, ink: string, blue: string, red: string, muted: string, ground: string }} c */
const theme = (type, c) => ({
  name: `augrid-${type}`,
  type,
  colors: { 'editor.background': c.ground, 'editor.foreground': c.text },
  tokenColors: [
    { settings: { foreground: c.text, background: c.ground } },
    { scope: ['comment', 'punctuation.definition.comment'], settings: { foreground: c.muted } },
    { scope: ['string', 'punctuation.definition.string', 'string.regexp', 'markup.inline.raw'], settings: { foreground: c.blue } },
    { scope: ['meta.template.expression', 'punctuation.definition.template-expression'], settings: { foreground: c.text } },
    { scope: ['constant.numeric', 'constant.language', 'support.constant.math', 'keyword.other.unit', 'constant.other.color'], settings: { foreground: c.red } },
    { scope: ['keyword.control', 'keyword.operator.new', 'keyword.operator.expression', 'storage.type', 'storage.modifier', 'entity.name.tag', 'markup.heading'], settings: { foreground: c.ink, fontStyle: 'bold' } },
    { scope: ['storage.type.function.arrow'], settings: { foreground: c.text, fontStyle: '' } },
    { scope: ['markup.deleted'], settings: { foreground: c.red } },
    { scope: ['markup.inserted'], settings: { foreground: c.blue } },
  ],
});

export const codeThemes = /** @type {any} */ ({
  light: theme('light', { text: '#1f2126', ink: '#000000', blue: '#0b4f8a', red: '#b00020', muted: '#565b66', ground: '#f1f3f6' }),
  dark: theme('dark', { text: '#edf0fa', ink: '#ffffff', blue: '#8fcbff', red: '#ff9a94', muted: '#afb9da', ground: '#121d42' }),
});
