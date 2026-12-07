import { useState } from 'react'
import MentionSuggest, { detectMention, applyMentions } from '@/Components/Common/MentionSuggest'

/**
 * Adds "@ opens the tag sheet" to any text box.
 *   const mp = useMentionPicker(text, setText, textRef)
 *   <textarea onChange={e => { setText(e.target.value); mp.check(e.target) }} onClick={e => mp.check(e.target)} />
 *   {mp.sheet}
 */
export default function useMentionPicker(value, setValue, ref) {
    const [mention, setMention] = useState(null)
    const check = (el) => setMention(detectMention(el.value, el.selectionStart))
    const sheet = mention ? (
        <MentionSuggest
            query={mention.query}
            onClose={() => { setMention(null); setTimeout(() => ref?.current?.focus(), 0) }}
            onPickMany={(us) => {
                const next = applyMentions(value, mention, us.map(u => u.username))
                setValue(next)
                setTimeout(() => { const el = ref?.current; if (el) { el.focus(); el.setSelectionRange(next.length, next.length) } }, 0)
            }}
        />
    ) : null
    return { check, sheet }
}
