import { describe, it, expect, beforeEach, vi } from 'vitest'
import { MAX_LOOKUPS, boardForReply, checkReplyKey, hasReplyKey, suggestReply } from '../../src/listen/suggest'
import { DEFAULT_REPLY_MODEL, saveCalendarGrant, saveReplyKey } from '../../src/core/store'
import { makePhrase } from '../../src/core/phrases'
import { warnings } from '../setup'

// A suggested answer to a question that was heard.
//
// **The riskiest thing in this app**, and these tests are arranged around that
// rather than around the HTTP. A machine offering words for somebody to say is
// one step from a machine deciding what they meant, so what is asserted here is
// the shape of the request, every way it can fail without costing anything, and
// that nothing it touches ever reaches a speaker.

const KEY = 'sk-ant-test-1234'

const replies = (text: string) =>
  vi.fn(
    async () =>
      new Response(JSON.stringify({ content: [{ type: 'text', text }] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
  )

const refuses = (status: number) => vi.fn(async () => new Response(JSON.stringify({ error: {} }), { status }))

/** The body of the one request that went out. */
type SystemBlock = { type: string; text: string; cache_control?: { type: string; ttl?: string } }

const sent = (fetcher: ReturnType<typeof vi.fn>) =>
  JSON.parse(String((fetcher.mock.calls as unknown as [string, RequestInit][])[0][1].body)) as {
    model: string
    max_tokens: number
    output_config?: { effort?: string }
    system: SystemBlock[]
    tools: { type?: string; name: string; max_uses?: number }[]
    messages: { role: string; content: string }[]
  }

/** Everything the model was told before the conversation, as one piece of text. */
const brief = (fetcher: ReturnType<typeof vi.fn>) =>
  sent(fetcher)
    .system.map(block => block.text)
    .join(' ')

const headers = (fetcher: ReturnType<typeof vi.fn>) =>
  ((fetcher.mock.calls as unknown as [string, RequestInit][])[0][1].headers ?? {}) as Record<string, string>

beforeEach(() => {
  localStorage.clear()
  saveReplyKey(KEY)
})

describe('whether it is set up at all', () => {
  it('says no before a key has been given', () => {
    localStorage.clear()
    expect(hasReplyKey()).toBe(false)
  })

  it('says yes once one has', () => {
    expect(hasReplyKey()).toBe(true)
  })
})

describe('asking for answers', () => {
  it('hands back what came, a line an answer', async () => {
    vi.stubGlobal('fetch', replies('Tea please\nCoffee please\nNeither, thank you'))
    await expect(suggestReply('Do you want tea or coffee?', '')).resolves.toMatchObject({
      status: 'ok',
      replies: ['Tea please', 'Coffee please', 'Neither, thank you'],
    })
  })

  /**
   * **A format a model cannot half-follow.** No JSON to be truncated, no beta
   * header, and a line that came back wearing a number costs its number rather
   * than the whole list — a board saying "1." out loud is what this is for.
   */
  it('takes the numbering, the bullets and the quotation marks off', async () => {
    vi.stubGlobal('fetch', replies('1. Tea please\n2) Coffee please\n- Neither\n• Water\n"Yes please"'))
    const result = await suggestReply('Tea or coffee?', '')
    expect(result).toMatchObject({
      status: 'ok',
      replies: ['Tea please', 'Coffee please', 'Neither', 'Water', 'Yes please'],
    })
  })

  it('drops the blank lines a list comes with', async () => {
    vi.stubGlobal('fetch', replies('Tea please\n\n   \nCoffee please\n'))
    const result = await suggestReply('Tea or coffee?', '')
    expect(result).toMatchObject({ status: 'ok', replies: ['Tea please', 'Coffee please'] })
  })

  // A second cell saying what the first says is a target spent for nothing.
  it('draws the same answer once, whatever case it came in', async () => {
    vi.stubGlobal('fetch', replies('Tea please\ntea please\nCoffee please'))
    const result = await suggestReply('Tea or coffee?', '')
    expect(result).toMatchObject({ status: 'ok', replies: ['Tea please', 'Coffee please'] })
  })

  /**
   * Twenty cells is a screen somebody can read by gaze. The twenty-first is one
   * nobody ever reaches, and the ones past it push the good answers off the
   * fold — so the cap is here as well as on the brief, which is a request.
   */
  it('takes twenty at the outside, however many came', async () => {
    vi.stubGlobal('fetch', replies([...Array(40)].map((_, i) => `Answer ${i}`).join('\n')))
    const result = await suggestReply('What now?', '')
    expect(result.status === 'ok' && result.replies).toHaveLength(20)
    expect(result.status === 'ok' && result.replies[19]).toBe('Answer 19')
  })

  // One is a perfectly good answer to some questions, and it is a list either
  // way — there is nothing else for the board to draw.
  it('hands back one where one is all that came', async () => {
    vi.stubGlobal('fetch', replies('Tea please'))
    await expect(suggestReply('Do you want tea?', '')).resolves.toMatchObject({
      status: 'ok',
      replies: ['Tea please'],
    })
  })

  it('sends the question, and the key in a header', async () => {
    const fetcher = replies('Tea please')
    vi.stubGlobal('fetch', fetcher)
    await suggestReply('Do you want tea or coffee?', '')

    expect(sent(fetcher).messages[0].content).toContain('Do you want tea or coffee?')
    // In a header rather than on the query string, for the reason every key in
    // this app is: a key in a URL ends up in logs, in history and in a referrer.
    expect(headers(fetcher)['x-api-key']).toBe(KEY)

    // And in that one place only. A key copied into a second header or onto the
    // URL is a key in somewhere nobody thought to look at.
    const [url, init] = (fetcher.mock.calls as unknown as [string, RequestInit][])[0]
    expect(String(url)).not.toContain(KEY)
    expect(String(init.body)).not.toContain(KEY)
    expect(Object.values(headers(fetcher)).filter(v => String(v).includes(KEY))).toHaveLength(1)
  })

  // Anthropic refuses a browser request without it.
  it('says it is coming from a browser on purpose', async () => {
    const fetcher = replies('Tea please')
    vi.stubGlobal('fetch', fetcher)
    await suggestReply('Do you want tea?', '')
    expect(headers(fetcher)['anthropic-dangerous-direct-browser-access']).toBe('true')
  })

  /**
   * Fast over clever where nothing has been chosen, the way the ElevenLabs model
   * is chosen: this is somebody mid-conversation with a person waiting in front
   * of them, and a better sentence that arrives ten seconds later is not a
   * better sentence.
   */
  it('asks a fast model for something short', async () => {
    const fetcher = replies('Tea please')
    vi.stubGlobal('fetch', fetcher)
    await suggestReply('Do you want tea?', '')

    expect(sent(fetcher).model).toBe(DEFAULT_REPLY_MODEL)
    // Twenty short answers and a search query, and no room for an essay.
    expect(sent(fetcher).max_tokens).toBeLessThanOrEqual(1200)
  })

  it('asks the model that was chosen in Settings', async () => {
    const fetcher = replies('Tea please')
    vi.stubGlobal('fetch', fetcher)
    await suggestReply('Do you want tea?', '', 'claude-sonnet-5')
    expect(sent(fetcher).model).toBe('claude-sonnet-5')
  })

  // A board last saved naming the model this build no longer offers asks the
  // one that succeeded it, rather than the quickest.
  it('asks the successor of a model it used to offer', async () => {
    const fetcher = replies('Tea please')
    vi.stubGlobal('fetch', fetcher)
    await suggestReply('Do you want tea?', '', 'claude-opus-5')
    expect(sent(fetcher).model).toBe('claude-opus-5-5')
  })

  /**
   * **A model that always thinks spends its thinking out of `max_tokens`.** At
   * the budget the others get, it could spend the lot before writing a single
   * answer — an empty list, on the board, from a service that worked. So it
   * gets room for both, and is asked to think as little as it will.
   */
  for (const model of ['claude-opus-5-5', 'claude-fable-5-1']) {
    it(`gives ${model} room to think and asks it to keep it short`, async () => {
      const fetcher = replies('Tea please')
      vi.stubGlobal('fetch', fetcher)
      await suggestReply('Do you want tea?', '', model)

      expect(sent(fetcher).max_tokens).toBeGreaterThan(1200)
      expect(sent(fetcher).output_config).toEqual({ effort: 'low' })
    })
  }

  // Haiku takes no effort at all and refuses a request that names one.
  for (const model of ['claude-haiku-4-5-20251001', 'claude-sonnet-5']) {
    it(`asks ${model} for no effort, and keeps it to the short budget`, async () => {
      const fetcher = replies('Tea please')
      vi.stubGlobal('fetch', fetcher)
      await suggestReply('Do you want tea?', '', model)

      expect(sent(fetcher).output_config).toBeUndefined()
      expect(sent(fetcher).max_tokens).toBeLessThanOrEqual(1200)
    })
  }

  /**
   * A thinking model's answer comes after its thinking. Read by position, the
   * first block is the thinking and the board would be handed nothing — read by
   * type after the last block that is not text, it is the answers.
   */
  it('reads the answers after a thinking block', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              content: [
                { type: 'thinking', thinking: '', signature: 'x' },
                { type: 'text', text: 'Tea please\nNo thanks' },
              ],
            }),
          ),
      ),
    )
    const result = await suggestReply('Do you want tea?', '', 'claude-opus-5-5')
    expect(result).toMatchObject({ status: 'ok', replies: ['Tea please', 'No thanks'] })
  })

  /**
   * Held to the list here as well as where it is stored. This is the last point
   * before it becomes somebody else's API call, and a name that is not one would
   * fail on the question rather than on the setting — which is the difference
   * between a board that answers badly and a board that will not answer.
   */
  it('falls back rather than asking for a model it cannot call', async () => {
    const fetcher = replies('Tea please')
    vi.stubGlobal('fetch', fetcher)
    await suggestReply('Do you want tea?', '', 'some-model-from-later')
    expect(sent(fetcher).model).toBe(DEFAULT_REPLY_MODEL)
  })

  /**
   * **The world it may answer for, the person it may not.** The guard used to be
   * written as facts in general, which a model reads as covering the capital of
   * France — so it dodged questions nobody could come to harm over and the whole
   * thing read as broken rather than careful.
   */
  /**
   * **An expert in whatever the question is about**, which is the one
   * instruction here to be clever rather than careful, and it earns its place:
   * the person answering cannot add the sentence the machine left out, since
   * every correction costs them a letter at a time. A vague answer is not a
   * starting point they can improve — it is the whole of what they get to say.
   */
  it('tells it to answer as somebody who knows the subject', async () => {
    const fetcher = replies('Take it with food, not on an empty stomach')
    vi.stubGlobal('fetch', fetcher)
    await suggestReply('Do you know what that tablet does?', '')

    const told = brief(fetcher)
    expect(told, 'nothing asks for expertise').toMatch(/as an expert in whatever it is about/i)
    expect(told, 'nothing asks for a particular answer').toMatch(
      /accurate and particular rather than vague or hedged/i,
    )
  })

  /**
   * And **not** a lecture. Knowing the subject is not talking like it: these are
   * words somebody says out loud to the person in front of them, through a
   * synthesiser, at a pace that makes a paragraph an ordeal for both of them.
   */
  it('holds the expertise to two sentences of plain words', async () => {
    const fetcher = replies('Take it with food')
    vi.stubGlobal('fetch', fetcher)
    await suggestReply('Do you know what that tablet does?', '')

    const told = brief(fetcher)
    expect(told).toMatch(/knowing the subject is not talking like one/i)
    expect(told).toMatch(/never a lecture/i)
    expect(told).toMatch(/at most two sentences/i)
  })

  /**
   * **Expert in the subject, never about them.** The one line that must survive
   * the expertise: a board that answered "yes, I took them at eight" to a
   * question about medication would be putting a clinical claim in somebody's
   * mouth, and an expert tone is exactly what would make it believed.
   */
  it('keeps the expertise off the person themselves', async () => {
    const fetcher = replies('Tea please')
    vi.stubGlobal('fetch', fetcher)
    await suggestReply('Did you take your tablets?', '')

    const told = brief(fetcher)
    expect(told).toMatch(/expert in the subject and never about them/i)
    expect(told).toMatch(/never state what they did/i)
  })

  it('tells it which facts are not its to state', async () => {
    const fetcher = replies('Tea please')
    vi.stubGlobal('fetch', fetcher)
    await suggestReply('Did you take your tablets?', '')

    const told = brief(fetcher)
    expect(told, 'the world is not off limits').toMatch(/question about the world you may answer/i)
    expect(told, 'the person is').toMatch(/never state what they did/i)
  })

  /**
   * The one capability here that costs time somebody is standing in front of
   * them for, so it is bounded hard: the model decides whether to search at all,
   * and may do it once.
   */
  it('offers it one search, and no more', async () => {
    const fetcher = replies('Tea please')
    vi.stubGlobal('fetch', fetcher)
    await suggestReply('Who won last night?', '')

    const tools = sent(fetcher).tools
    expect(tools).toHaveLength(1)
    expect(tools[0].type).toMatch(/^web_search/)
    expect(tools[0].max_uses).toBe(1)
  })

  /**
   * The limits the brief puts on it, which are the whole of the safety argument:
   * one short reply, in the first person, and **nothing invented about a person
   * it knows nothing about.** A board answering "yes, I took them at eight" to a
   * question about medication would be putting a clinical claim in somebody's
   * mouth.
   */
  it('tells the model what it may not do', async () => {
    const fetcher = replies('Tea please')
    vi.stubGlobal('fetch', fetcher)
    await suggestReply('Did you take your tablets?', '')

    const told = brief(fetcher)
    expect(told).toMatch(/first person/i)
    expect(told).toMatch(/never state what they did/i)
    expect(told).toMatch(/at most two sentences/i)
  })

  /**
   * A bare API call carries no clock. Without the date, every question with a
   * *when* in it was answered out of a model's training data as though the year
   * had not moved — which reads as the thing being wrong rather than limited.
   */
  it('tells it what day it is', async () => {
    const fetcher = replies('Tuesday')
    vi.stubGlobal('fetch', fetcher)
    await suggestReply('What day is it?', '')

    const stamp = new Date().toLocaleDateString('en-CA', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
    expect(brief(fetcher)).toContain(stamp)
  })

  // The suggestion is going into the message box to be read by the person who
  // would have to say it, and everything else they read is in their language.
  it('asks for the reply in the board’s own language', async () => {
    const fetcher = replies('Té por favor')
    vi.stubGlobal('fetch', fetcher)
    await suggestReply('¿Quieres té o café?', 'es-PR')
    expect(brief(fetcher)).toContain('es-PR')
  })

  it('says nothing about a language when the board has none', async () => {
    const fetcher = replies('Tea please')
    vi.stubGlobal('fetch', fetcher)
    await suggestReply('Do you want tea?', '')
    expect(brief(fetcher)).not.toMatch(/Write the reply in/)
  })

  /**
   * A turn with a search in it holds several blocks: whatever the model said
   * before it looked anything up, the search, what came back, and then the
   * answer. **Only the last of those is the reply.** Joining them all would put
   * "let me look that up" into the message box in front of the words.
   */
  it('takes the answer after a search, and not the thinking aloud before it', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              content: [
                { type: 'text', text: 'Let me look that up for you.' },
                { type: 'server_tool_use', name: 'web_search', input: { query: 'who won last night' } },
                { type: 'web_search_tool_result', content: [{ title: 'Result', url: 'https://example.test' }] },
                { type: 'text', text: 'City won, two one.' },
              ],
            }),
            { status: 200, headers: { 'content-type': 'application/json' } },
          ),
      ),
    )
    await expect(suggestReply('Who won last night?', '')).resolves.toMatchObject({
      status: 'ok',
      replies: ['City won, two one.'],
    })
  })

  it('says so when a search came back and the model said nothing after it', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              content: [
                { type: 'text', text: 'Let me look that up.' },
                { type: 'web_search_tool_result', content: [] },
              ],
            }),
            { status: 200, headers: { 'content-type': 'application/json' } },
          ),
      ),
    )
    const result = await suggestReply('Who won last night?', '')
    expect(result.status).toBe('error')
  })

  /**
   * **Only the parts that are the answers.** A block of some other kind carrying
   * a `text` field is the case this guards: a model's own working, drawn on an
   * assistive board for somebody to say out loud, would be the worst thing this
   * feature could do.
   */
  it('joins a reply that came back in pieces, and takes nothing that is not it', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              content: [
                { type: 'thinking', text: 'They probably want tea, but' },
                { type: 'text', text: 'Tea ' },
                { type: 'text', text: 'please' },
              ],
            }),
            { status: 200, headers: { 'content-type': 'application/json' } },
          ),
      ),
    )
    await expect(suggestReply('Tea or coffee?', '')).resolves.toMatchObject({
      status: 'ok',
      replies: ['Tea please'],
    })
  })
})

/**
 * Every one of these is a value rather than a throw, and every one of them costs
 * a suggestion and nothing else. The message box is left exactly as it was.
 */
describe('when it does not work', () => {
  it('refuses to ask with no key', async () => {
    localStorage.clear()
    const fetcher = replies('Tea please')
    vi.stubGlobal('fetch', fetcher)

    const result = await suggestReply('Tea or coffee?', '')

    expect(result).toEqual({ status: 'error', error: expect.stringMatching(/Settings/) })
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('refuses to ask about nothing', async () => {
    const fetcher = replies('Tea please')
    vi.stubGlobal('fetch', fetcher)

    const result = await suggestReply('   ', '')

    expect(result.status).toBe('error')
    expect(fetcher).not.toHaveBeenCalled()
  })

  // `refused` is what closes the question box: nothing it does will work until
  // the key changes. A service having trouble is not that, and does not close it.
  it('names a key that was not accepted, and where to fix it', async () => {
    vi.stubGlobal('fetch', refuses(401))
    const result = await suggestReply('Tea or coffee?', '')
    expect(result).toEqual({ status: 'error', error: expect.stringMatching(/Settings/), refused: true })

    vi.stubGlobal('fetch', refuses(403))
    expect(await suggestReply('Tea or coffee?', '')).toMatchObject({ refused: true })
    for (const status of [429, 500]) {
      vi.stubGlobal('fetch', refuses(status))
      expect(await suggestReply('Tea or coffee?', ''), `${status} closed the box`).not.toHaveProperty('refused')
    }
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')))
    expect(await suggestReply('Tea or coffee?', ''), 'offline closed the box').not.toHaveProperty('refused')
  })

  it('names the rest of what a service can say', async () => {
    for (const [status, said] of [
      [403, /not allowed/i],
      [429, /too many/i],
      [500, /having trouble/i],
      [418, /said 418/i],
    ] as [number, RegExp][]) {
      vi.stubGlobal('fetch', refuses(status))
      const result = await suggestReply('Tea or coffee?', '')
      expect(result.status === 'error' && result.error, String(status)).toMatch(said)
    }
  })

  it('says so when the service cannot be reached', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')))
    await expect(suggestReply('Tea or coffee?', '')).resolves.toEqual({
      status: 'error',
      error: expect.stringMatching(/could not reach/i),
    })
  })

  /**
   * Read rather than trusted, like everything else that comes off a wire here.
   * A block whose words are not words would otherwise be stringified into the
   * message box, and `[object Object]` is a thing somebody would then be
   * offered to say out loud.
   */
  it('takes nothing out of a block whose words are not words', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ content: [{ type: 'text', text: { parts: ['Tea', 'please'] } }] }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }),
      ),
    )
    const result = await suggestReply('Tea or coffee?', '')
    expect(result.status).toBe('error')
  })

  it('says so when nothing came back to say', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ content: [] }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }),
      ),
    )
    const result = await suggestReply('Tea or coffee?', '')
    expect(result.status).toBe('error')
  })

  it('says so when the answer is not JSON at all', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('<html>', { status: 200 })),
    )
    const result = await suggestReply('Tea or coffee?', '')
    expect(result.status).toBe('error')
  })

  it('never throws, whatever comes back', async () => {
    for (const stub of [
      () => Promise.reject(new Error('boom')),
      vi.fn(async () => new Response('nonsense', { status: 200 })),
      refuses(500),
    ]) {
      vi.stubGlobal('fetch', stub)
      await expect(suggestReply('Tea or coffee?', '')).resolves.toHaveProperty('status')
    }
  })
})

/**
 * The rule every failure in this app follows: **never the words, and never the
 * key.** A console ends up in every screen-share and bug report from then on.
 */
describe('what reaches the console', () => {
  it('names the operation and the failure, and neither the question nor the key', async () => {
    vi.stubGlobal('fetch', refuses(401))
    await suggestReply('Did you take your tablets?', '')

    const said = warnings.join(' ')
    expect(said).toMatch(/suggest/)
    expect(said).not.toContain('tablets')
    expect(said).not.toContain(KEY)
  })

  it('says nothing about the reply it was given either', async () => {
    vi.stubGlobal('fetch', replies('Yes, at eight this morning'))
    await suggestReply('Did you take your tablets?', '')
    expect(warnings.join(' ')).not.toMatch(/eight this morning/)
  })
})

/**
 * A gap, not a question back.
 *
 * What the model may not state about the person it leaves a hole in, which
 * becomes a blank in the cell it is drawn on — see `tests/talk/suggestions`,
 * where the hole is opened out and the caret goes into it. Asking "which
 * tablets?" would be a machine interviewing somebody who is already having to
 * spell their answers out one letter at a time.
 */
describe('a gap where a fact would go', () => {
  beforeEach(() => saveReplyKey(KEY))

  it('asks the model for a gap rather than a question back', async () => {
    const fetcher = replies('Tea please')
    vi.stubGlobal('fetch', fetcher)
    await suggestReply('Did you take your tablets?', '')

    const told = brief(fetcher)
    expect(told).toMatch(/gap where the fact goes/i)
    expect(told).toMatch(/never ask them a question back/i)
  })

  /**
   * **Real answers beat a gap.** A question with a handful of answers is what
   * twenty cells are for, and a single line with a hole in it asks somebody who
   * spells at one letter a dwell to do the work the model could have done.
   */
  it('asks for the answers themselves where a question has them', async () => {
    const fetcher = replies('Tea please')
    vi.stubGlobal('fetch', fetcher)
    await suggestReply('Tea or coffee?', '')
    expect(brief(fetcher)).toMatch(/give each its own line rather than one line with a gap/i)
  })

  // Handed back as the model wrote it. Opening the gap out is the board's
  // business, because the board is where the caret has to land in it.
  it('hands the gap back as it came', async () => {
    vi.stubGlobal('fetch', replies('I took them at ___ this morning'))
    const result = await suggestReply('When did you take them?', '')
    expect(result).toMatchObject({ status: 'ok', replies: ['I took them at ___ this morning'] })
  })
})

/**
 * Today's conversation.
 *
 * "Tea or coffee?" followed by "milk?" is one exchange, and a reply to the
 * second that had never seen the first would be answering a different question.
 */
describe('what was asked before', () => {
  beforeEach(() => saveReplyKey(KEY))

  const earlier = (at: number, question: string, reply: string) => ({ at, question, reply })

  it('goes back as the turns it was', async () => {
    const fetcher = replies('Yes please')
    vi.stubGlobal('fetch', fetcher)

    await suggestReply('Milk?', '', undefined, [earlier(1, 'Tea or coffee?', 'Tea please')])

    expect(sent(fetcher).messages).toEqual([
      { role: 'user', content: 'Someone just asked me: Tea or coffee?' },
      { role: 'assistant', content: 'Tea please' },
      { role: 'user', content: 'Someone just asked me: Milk?' },
    ])
  })

  it('sends only the question where there is nothing before it', async () => {
    const fetcher = replies('Tea please')
    vi.stubGlobal('fetch', fetcher)
    await suggestReply('Tea or coffee?', '')
    expect(sent(fetcher).messages).toHaveLength(1)
  })

  it('keeps them in the order they happened', async () => {
    const fetcher = replies('Yes')
    vi.stubGlobal('fetch', fetcher)

    await suggestReply('And sugar?', '', undefined, [
      earlier(1, 'Tea or coffee?', 'Tea please'),
      earlier(2, 'Milk?', 'Yes please'),
    ])

    expect(sent(fetcher).messages.map(m => m.content)).toEqual([
      'Someone just asked me: Tea or coffee?',
      'Tea please',
      'Someone just asked me: Milk?',
      'Yes please',
      'Someone just asked me: And sugar?',
    ])
  })
})

/**
 * **Their own words first.** Every phrase on the board goes with the question,
 * and a reply that is one of them is in words the person chose, on a board they
 * already know how to read.
 */
describe('the phrases on the board', () => {
  const BOARD = ['Tea please', 'No thank you', 'I would like ___']
  const ask = (language = '', board = BOARD) => {
    const fetcher = replies('Tea please')
    vi.stubGlobal('fetch', fetcher)
    return suggestReply('Tea or coffee?', language, undefined, [], board).then(() => fetcher)
  }
  const boardBlock = (fetcher: ReturnType<typeof vi.fn>) => sent(fetcher).system.find(b => b.cache_control)

  it('gives it every one of them, a line each', async () => {
    const block = boardBlock(await ask())
    expect(block?.text).toContain('\nTea please\nNo thank you\nI would like ___')
  })

  /**
   * **A third of the list, and their own words exactly.** Told to offer the ones
   * that answer the question, a model with two thousand phrases in front of it
   * filled all twenty from the table: a board that size holds something loosely
   * on topic for anything anybody ever asks, and the feature became a search of
   * the board. What somebody is missing when they are asked something is
   * usually the words they have not got.
   */
  it('tells it to use them for a third of the list, word for word', async () => {
    const told = brief(await ask())
    expect(told).toMatch(/exactly as they are, gaps included/i)
    expect(told, 'no share of the list is named').toMatch(/at most a third of the list/i)
    expect(told, 'nothing says who writes the rest').toMatch(/write the rest of the list yourself/i)
    expect(told, 'nothing asks for the words their board has not got').toMatch(/their board has not got/i)
  })

  // A question that needed looking up is the one kind an assistive board cannot
  // answer out of itself, and the search is already paid for by then.
  it('tells it to answer from what it looked up as well', async () => {
    expect(brief(await ask())).toMatch(/let some of those use what you found/i)
  })

  // The first few cells are the ones a tired reader gets to, and all of one
  // kind there is a list that reads as a single answer.
  it('asks for the three kinds mixed through the list rather than grouped', async () => {
    expect(brief(await ask())).toMatch(/mix the three kinds through the list rather than grouping them/i)
  })

  /**
   * **What they can say, not what is true of them.** The rule about whose facts
   * lets the model state what "is in what you were sent", and a board holding
   * "I have taken my tablets" was sent — so without this line the board would be
   * read as the very evidence the rule exists to withhold.
   */
  it('tells it the phrases are not facts about them', async () => {
    expect(brief(await ask())).toMatch(/what they are able to say, not facts about them/i)
  })

  /**
   * **The cap is enforced, because a brief is a request.** A list that came back
   * all from the board loses its overflow and is drawn shorter — which is the
   * visible sign the brief was not followed, and better than twenty cells of a
   * board the person can read for themselves.
   */
  it('keeps no more than a third of the list from their board', async () => {
    const board = [...Array(20)].map((_, i) => `Their phrase ${i}`)
    const fetcher = replies(board.join('\n'))
    vi.stubGlobal('fetch', fetcher)

    const result = await suggestReply('What now?', '', undefined, [], board)
    expect(result.status === 'ok' && result.replies).toHaveLength(7)
    // The best of them, in the order the model put them in.
    expect(result.status === 'ok' && result.replies[0]).toBe('Their phrase 0')
  })

  /**
   * **It drops rather than reorders.** Best-first is the model's judgement and
   * there is nothing here to put in its place, so what is kept is kept where it
   * was — the overflow off the board goes and everything else stays put.
   */
  it('keeps everything it wrote itself, in the order it wrote them', async () => {
    const board = [...Array(10)].map((_, i) => `Their phrase ${i}`)
    const came = [
      'Their phrase 0',
      'Something it wrote',
      'Their phrase 1',
      'Another it wrote',
      ...board.slice(2),
      'A third it wrote',
    ]
    vi.stubGlobal('fetch', replies(came.join('\n')))

    const result = await suggestReply('What now?', '', undefined, [], board)
    const kept = result.status === 'ok' ? result.replies : []
    expect(kept.filter(r => !board.includes(r))).toEqual([
      'Something it wrote',
      'Another it wrote',
      'A third it wrote',
    ])
    expect(kept.filter(r => board.includes(r))).toHaveLength(7)
    expect(kept.slice(0, 4)).toEqual([
      'Their phrase 0',
      'Something it wrote',
      'Their phrase 1',
      'Another it wrote',
    ])
  })

  /**
   * Thirteen thousand tokens, the same from one question to the next. **Nothing
   * that changes between questions may sit in the cached block or before it** —
   * the date least of all, which would write the board again every morning and
   * look like a cache that simply never works.
   */
  it('marks the board for an hour’s caching, with nothing that changes ahead of it', async () => {
    const fetcher = await ask()
    const { system } = sent(fetcher)
    const at = system.findIndex(b => b.cache_control)

    expect(system[at].cache_control).toEqual({ type: 'ephemeral', ttl: '1h' })
    expect(
      system.filter(b => b.cache_control),
      'one mark, on the board',
    ).toHaveLength(1)

    const stamp = new Date().toLocaleDateString('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' })
    const cached = system
      .slice(0, at + 1)
      .map(b => b.text)
      .join(' ')
    expect(cached, 'the date is inside the cached part').not.toContain(stamp)
    expect(cached, 'the question is inside the cached part').not.toContain('Tea or coffee?')
    expect(
      system
        .slice(at + 1)
        .map(b => b.text)
        .join(' '),
    ).toContain(stamp)
  })

  it('asks for no caching and says nothing about a board when there is none', async () => {
    const fetcher = await ask('', [])
    expect(boardBlock(fetcher)).toBeUndefined()
    expect(brief(fetcher)).not.toMatch(/phrases on their board/i)
  })

  // The board is in the words it was written in; a reply asked for in another
  // language must still be allowed to be one of them.
  it('lets a reply in another language be a phrase off the board', async () => {
    expect(brief(await ask('es-PR'))).toMatch(/Write the reply in es-PR, translating a phrase from their board/)
    expect(brief(await ask('es-PR', []))).toMatch(/Write the reply in es-PR\./)
  })
})

describe('the board as the model is given it', () => {
  const lines = (...sources: string[]) => boardForReply(sources.map(source => makePhrase(source, 'Test')))

  /**
   * **A choice is a gap.** Which of them is theirs to say, and it is usually the
   * very fact the model is kept from stating — "I want the red one" is a want.
   * Written the way a gap in a reply is written, so a phrase chosen off the
   * board lands with the caret in it, as one chosen off the grid does.
   */
  it('writes a slot with a choice in it as a gap', () => {
    expect(lines("I want the {['red', 'blue']} one")).toEqual(['I want the ___ one'])
  })

  it('writes a slot with nothing in it as a gap', () => {
    expect(lines('I need to see the doctor for {nosuchlist}.')).toEqual(['I need to see the doctor for ___.'])
  })

  // One option is how the board reads it: the word, with no choosing to do.
  it('writes a slot with one option as that word', () => {
    expect(lines("A cup of {['tea']}, please")).toEqual(['A cup of tea, please'])
  })

  it('takes the markup off, as speech does', () => {
    expect(lines('**Help** me with _this_')).toEqual(['Help me with this'])
  })

  /**
   * **The gaps are held apart from the markup** while it comes off. Two gaps
   * with a word between them are three underscores, a word, and three more —
   * which is emphasis, if the markup is read with the gaps already written in.
   */
  it('keeps two gaps as gaps rather than reading them as emphasis', () => {
    expect(lines("Tell {['Ann', 'Bob']} that {['yes', 'no']}")).toEqual(['Tell ___ that ___'])
  })

  // A button for going somewhere; its label is nothing anybody says.
  it('leaves out a phrase that is only a link, and keeps one that is a sentence', () => {
    expect(
      lines(
        "[Today's menu](https://example.com/menu)",
        'Have a look at [the menu](https://example.com/menu) later',
      ),
    ).toEqual(['Have a look at the menu later'])
  })

  // "Good morning" is filed under three categories on purpose, and three copies
  // are three times the tokens and no more likely to be the answer.
  it('gives each wording once', () => {
    expect(lines('Good morning', 'Hello', 'Good morning')).toEqual(['Good morning', 'Hello'])
  })

  it('puts a phrase written over several lines on one', () => {
    expect(lines('First this\nand then that')).toEqual(['First this and then that'])
  })
})

/**
 * **A key is checked before it is saved**, the way an ElevenLabs key is linked:
 * one saved unchecked opens the question box to a key that has never worked,
 * and the first anybody hears of it is with a person waiting for an answer.
 * Listing the models costs nothing and needs a working key.
 */
describe('checking a key', () => {
  const lists = () => vi.fn(async () => new Response(JSON.stringify({ data: [] }), { status: 200 }))

  it('asks Anthropic for its models, with the key, from a browser on purpose', async () => {
    const fetcher = lists()
    vi.stubGlobal('fetch', fetcher)

    expect(await checkReplyKey(`  ${KEY}  `)).toEqual({ ok: true })
    const [url, init] = (fetcher.mock.calls as unknown as [string, RequestInit][])[0]!
    expect(url).toBe('https://api.anthropic.com/v1/models?limit=1')
    expect(init.method ?? 'GET', 'it spends something').toBe('GET')
    expect(init.body).toBeUndefined()
    expect(headers(fetcher)).toMatchObject({
      'x-api-key': KEY,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    })
  })

  it('refuses a key Anthropic turns away, and says what to check', async () => {
    for (const status of [401, 403]) {
      vi.stubGlobal('fetch', refuses(status))
      expect(await checkReplyKey(KEY)).toEqual({ ok: false, error: expect.stringMatching(/did not accept/) })
    }
  })

  it('refuses what it could not check, rather than saving it anyway', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')))
    expect(await checkReplyKey(KEY)).toEqual({ ok: false, error: expect.stringMatching(/Could not reach/) })
    vi.stubGlobal('fetch', refuses(529))
    expect(await checkReplyKey(KEY)).toEqual({ ok: false, error: expect.stringMatching(/529/) })
  })

  it('asks nothing about an empty key', async () => {
    const fetcher = lists()
    vi.stubGlobal('fetch', fetcher)
    expect((await checkReplyKey('   ')).ok).toBe(false)
    expect(fetcher).not.toHaveBeenCalled()
  })

  // A key in a console is a key in a screenshot.
  it('never puts the key in the console', async () => {
    vi.stubGlobal('fetch', refuses(401))
    await checkReplyKey(KEY)
    expect(warnings.length, 'a refusal went unsaid').toBeGreaterThan(0)
    expect(warnings.join(' ')).not.toContain(KEY)
  })
})

/**
 * **Their calendar, as a tool the model asks for** — offered only where Google
 * was told yes to it at sign-in, looked at for the days the model names, and
 * then it must answer: somebody is waiting.
 */
describe('their calendar', () => {
  const ANTHROPIC = 'https://api.anthropic.com/v1/messages'

  /** Anthropic answering each request with the next turn, and Google with the dentist. */
  function conversation(...turns: { content: unknown[]; stop_reason: string }[]) {
    const fetcher = vi.fn(async (url: string, _init?: RequestInit) => {
      const json = (body: unknown) =>
        new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } })
      if (url === ANTHROPIC) return json(turns.shift() ?? turns[turns.length - 1])
      if (url === '/api/google-token') return json({ access_token: 'access', expires_in: 3599, scope: '' })
      return json({
        items: [
          {
            summary: 'Dentist',
            start: { dateTime: '2026-11-19T10:00:00+00:00' },
            end: { dateTime: '2026-11-19T10:30:00+00:00' },
          },
        ],
      })
    })
    vi.stubGlobal('fetch', fetcher)
    const asked = () =>
      fetcher.mock.calls
        .filter(([url]) => url === ANTHROPIC)
        .map(([, init]) => JSON.parse(String(init!.body)) as Record<string, unknown> & { messages: unknown[] })
    return { fetcher, asked }
  }

  const look = (id: string) => ({
    type: 'tool_use',
    id,
    name: 'calendar_events',
    input: { from: '2026-11-19', to: '2026-11-19', search: 'dentist' },
  })

  it('is not offered without a grant, and nothing about it is said', async () => {
    const fetcher = replies('Tea please')
    vi.stubGlobal('fetch', fetcher)
    await suggestReply('When is the dentist?', 'English')
    expect(sent(fetcher).tools.map(t => t.name)).toEqual(['web_search'])
    expect(brief(fetcher)).not.toMatch(/calendar/i)
  })

  it('is offered with a grant, as what was planned and never what happened', async () => {
    saveCalendarGrant({ refreshToken: 'refresh' })
    const fetcher = replies('Tomorrow at ten')
    vi.stubGlobal('fetch', fetcher)
    await suggestReply('When is the dentist?', 'English')
    expect(sent(fetcher).tools.map(t => t.name)).toEqual(['web_search', 'calendar_events'])
    const told = brief(fetcher)
    expect(told).toMatch(/only as what was planned/i)
    expect(told).toMatch(/never that it took place/i)
    // "This afternoon" and "on Friday" need the weekday, the time and the zone.
    expect(told).toMatch(/It is \w+day, \d\d:\d\d, in the .+ time zone\./)
  })

  it('answers a look and sends it back with the turn that asked', async () => {
    saveCalendarGrant({ refreshToken: 'refresh' })
    const asking = { content: [{ type: 'text', text: 'Let me look.' }, look('look-1')], stop_reason: 'tool_use' }
    const { asked } = conversation(asking, {
      content: [{ type: 'text', text: "Tomorrow at ten\nI've got the dentist at ten tomorrow" }],
      stop_reason: 'end_turn',
    })
    const result = await suggestReply('When is the dentist?', 'English')
    // "Let me look." was said before the look, and is not an answer.
    expect(result).toMatchObject({
      status: 'ok',
      replies: ['Tomorrow at ten', "I've got the dentist at ten tomorrow"],
    })

    const [, second] = asked()
    const messages = second.messages as { role: string; content: unknown }[]
    expect(messages.at(-2)).toEqual({ role: 'assistant', content: asking.content })
    expect(messages.at(-1)).toEqual({
      role: 'user',
      content: [{ type: 'tool_result', tool_use_id: 'look-1', content: '2026-11-19 10:00 to 10:30: Dentist' }],
    })
  })

  it(`looks ${MAX_LOOKUPS} times at the outside, and then must answer`, async () => {
    saveCalendarGrant({ refreshToken: 'refresh' })
    const looking = { content: [look('again')], stop_reason: 'tool_use' }
    const { asked } = conversation(looking, looking, {
      content: [{ type: 'text', text: 'Tomorrow at ten' }],
      stop_reason: 'end_turn',
    })
    expect(await suggestReply('When is the dentist?', 'English')).toMatchObject({
      status: 'ok',
      replies: ['Tomorrow at ten'],
    })
    const requests = asked()
    expect(requests).toHaveLength(MAX_LOOKUPS + 1)
    expect(requests.slice(0, -1).every(r => !('tool_choice' in r))).toBe(true)
    expect(requests.at(-1)!.tool_choice).toEqual({ type: 'none' })
  })
})

/**
 * **An appointment on an answer**, and their contacts. Nothing here touches
 * the calendar — a change is carried on the answer and made only when it is
 * said — so what is tested is what the model is offered, what comes off the
 * words, and that a change can name only what the model was shown.
 */
describe('appointments and contacts', () => {
  const ANTHROPIC = 'https://api.anthropic.com/v1/messages'
  const EVENTS = 'https://www.googleapis.com/auth/calendar.events'
  const CONTACTS = 'https://www.googleapis.com/auth/contacts.readonly'

  function conversation(...turns: { content: unknown[]; stop_reason: string }[]) {
    const fetcher = vi.fn(async (url: string, _init?: RequestInit) => {
      const json = (body: unknown) =>
        new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } })
      if (url === ANTHROPIC) return json(turns.shift() ?? turns[turns.length - 1])
      if (url === '/api/google-token') return json({ access_token: 'access', expires_in: 3599, scope: '' })
      if (url.startsWith('https://people.googleapis.com'))
        return json({
          results: [
            { person: { names: [{ displayName: 'Sam Smith' }], emailAddresses: [{ value: 'sam@example.com' }] } },
          ],
        })
      return json({
        items: [
          {
            id: 'ev1',
            summary: 'Dentist',
            start: { dateTime: '2026-11-19T10:00:00+00:00' },
            end: { dateTime: '2026-11-19T10:30:00+00:00' },
          },
        ],
      })
    })
    vi.stubGlobal('fetch', fetcher)
    return fetcher
  }
  const answer = (text: string) => ({ content: [{ type: 'text', text }], stop_reason: 'end_turn' })
  const tool = (id: string, name: string, input: Record<string, unknown>) => ({
    content: [{ type: 'tool_use', id, name, input }],
    stop_reason: 'tool_use',
  })
  const dinner = '{"calendar":"add","title":"Dinner with Sam","start":"2026-12-04T19:00","end":"2026-12-04T21:00"}'

  it('offers the contacts and the change only as far as Google allowed them', async () => {
    saveCalendarGrant({ refreshToken: 'refresh', scope: `openid ${EVENTS} ${CONTACTS}` })
    const fetcher = conversation(answer('Yes please'))
    await suggestReply('Dinner on Friday?', 'English')
    expect(sent(fetcher).tools.map(t => t.name)).toEqual(['web_search', 'calendar_events', 'find_contacts'])
    expect(brief(fetcher)).toMatch(/made in their calendar only if they choose that answer and say it/i)

    saveCalendarGrant({ refreshToken: 'refresh' })
    const reading = conversation(answer('Yes please'))
    await suggestReply('Dinner on Friday?', 'English')
    expect(sent(reading).tools.map(t => t.name)).toEqual(['web_search', 'calendar_events'])
    expect(brief(reading)).not.toMatch(/find_contacts|"calendar":"add"/)
  })

  it('takes the appointment off the words, and hands it back beside them', async () => {
    saveCalendarGrant({ refreshToken: 'refresh', scope: `openid ${EVENTS}` })
    conversation(answer(`Yes, I'd love to come at seven ${dinner}\nNo thank you`))
    const result = await suggestReply('Dinner on Friday at seven?', 'English')
    expect(result).toEqual({
      status: 'ok',
      replies: ["Yes, I'd love to come at seven", 'No thank you'],
      changes: [
        { kind: 'add', title: 'Dinner with Sam', start: '2026-12-04T19:00', end: '2026-12-04T21:00' },
        null,
      ],
    })
  })

  // A brace is never something anybody says.
  it('never leaves JSON in the words, whatever it held', async () => {
    saveCalendarGrant({ refreshToken: 'refresh', scope: `openid ${EVENTS}` })
    conversation(
      answer('Yes please {"calendar":"add","title":\nCancel it {"calendar":"cancel","event":"made-up"}'),
    )
    const result = await suggestReply('Dinner?', 'English')
    expect(result).toEqual({ status: 'ok', replies: ['Yes please', 'Cancel it'], changes: [null, null] })
  })

  it.each([
    ['the calendar was only allowed to be read', undefined, `Yes please ${dinner}`],
    ['the answer has a gap in it', `openid ${EVENTS}`, `Yes, at ___ ${dinner}`],
  ])('carries nothing where %s', async (_, scope, line) => {
    saveCalendarGrant(scope ? { refreshToken: 'refresh', scope } : { refreshToken: 'refresh' })
    conversation(answer(line))
    const result = await suggestReply('Dinner?', 'English')
    expect(result.status === 'ok' && result.changes).toEqual([null])
  })

  it('moves an event it read, and invites somebody it looked up', async () => {
    saveCalendarGrant({ refreshToken: 'refresh', scope: `openid ${EVENTS} ${CONTACTS}` })
    conversation(
      {
        content: [
          { type: 'tool_use', id: 'a', name: 'calendar_events', input: { from: '2026-11-19', to: '2026-11-19' } },
          { type: 'tool_use', id: 'b', name: 'find_contacts', input: { name: 'Sam' } },
        ],
        stop_reason: 'tool_use',
      },
      answer(
        [
          'Can we make it eleven? {"calendar":"move","event":"ev1","start":"2026-11-19T11:00","end":"2026-11-19T11:30"}',
          'Yes, and bring Sam {"calendar":"add","title":"Lunch","start":"2026-11-20T12:00","end":"2026-11-20T13:00","invite":["sam@example.com"]}',
          'Bring Ann too {"calendar":"add","title":"Lunch","start":"2026-11-20T12:00","end":"2026-11-20T13:00","invite":["ann@example.com"]}',
        ].join('\n'),
      ),
    )
    const result = await suggestReply('Is the dentist still at ten?', 'English')
    expect(result.status === 'ok' && result.changes).toEqual([
      { kind: 'move', event: 'ev1', title: 'Dentist', start: '2026-11-19T11:00', end: '2026-11-19T11:30' },
      {
        kind: 'add',
        title: 'Lunch',
        start: '2026-11-20T12:00',
        end: '2026-11-20T13:00',
        invite: [{ email: 'sam@example.com', name: 'Sam Smith' }],
      },
      // Nobody it was shown.
      null,
    ])
  })

  it('refuses a change to an event it was never shown', async () => {
    saveCalendarGrant({ refreshToken: 'refresh', scope: `openid ${EVENTS}` })
    const fetcher = conversation(answer('Cancel the dentist {"calendar":"cancel","event":"ev1"}'))
    const result = await suggestReply('Shall I cancel the dentist?', 'English')
    expect(result.status === 'ok' && result.changes).toEqual([null])
    // And nothing was changed on the way: a change is only ever made from Speak.
    expect(fetcher.mock.calls.every(([url]) => !String(url).startsWith('https://www.googleapis.com'))).toBe(true)
  })

  it('looks a name up with find_contacts and sends back what it found', async () => {
    saveCalendarGrant({ refreshToken: 'refresh', scope: `openid ${CONTACTS}` })
    const fetcher = conversation(tool('c', 'find_contacts', { name: 'Sam' }), answer("It's sam@example.com"))
    await suggestReply("What's Sam's email?", 'English')
    const requests = fetcher.mock.calls.filter(([url]) => url === ANTHROPIC)
    const messages = JSON.parse(String(requests[1][1]!.body)).messages as { content: unknown }[]
    expect(messages.at(-1)!.content).toEqual([
      { type: 'tool_result', tool_use_id: 'c', content: 'Sam Smith — email sam@example.com' },
    ])
  })
})
