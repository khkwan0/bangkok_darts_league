const URL_IN_TEXT = /https?:\/\/[^\s<>"']+/gi

export type MessageLinkPart =
  | {type: 'text'; value: string}
  | {type: 'url'; value: string; href: string}

function stripTrailingPunctuation(raw: string): string {
  return raw.replace(/[),.;:!?\]]+$/g, '')
}

/** Shorten a URL for bubble display while keeping host and tip of the path. */
export function truncateUrl(url: string, max = 42): string {
  if (url.length <= max) return url
  const keep = Math.max(12, Math.floor((max - 1) / 2))
  return `${url.slice(0, keep)}…${url.slice(-keep)}`
}

export function isTruncatedUrl(url: string, max = 42): boolean {
  return url.length > max
}

/** Split message text into plain segments and URL segments. */
export function splitMessageLinks(text: string): MessageLinkPart[] {
  if (!text) return []
  const parts: MessageLinkPart[] = []
  const pattern = new RegExp(URL_IN_TEXT.source, 'gi')
  let last = 0
  let match: RegExpExecArray | null
  while ((match = pattern.exec(text)) != null) {
    const raw = match[0]
    const href = stripTrailingPunctuation(raw)
    const start = match.index
    const end = start + href.length
    if (start > last) {
      parts.push({type: 'text', value: text.slice(last, start)})
    }
    if (href) {
      parts.push({type: 'url', value: href, href})
    }
    // Keep any trailing punctuation that was stripped as plain text.
    if (end < start + raw.length) {
      parts.push({type: 'text', value: text.slice(end, start + raw.length)})
      last = start + raw.length
    } else {
      last = end
    }
  }
  if (last < text.length) {
    parts.push({type: 'text', value: text.slice(last)})
  }
  return parts.length > 0 ? parts : [{type: 'text', value: text}]
}
