import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { cleanup, fireEvent, render, act } from '@testing-library/react'
import App from '../../src/App'
import { loadReplyContext, saveAnswers, saveCalendarGrant, saveReplyKey } from '../../src/core/store'
import { SHIPPED_APOLOGIES, WAITING_MS } from '../../src/listen/apology'
import { PROSE_ICONS } from '../../src/ui/prose-icons'
import { KEY_REFUSED } from '../../src/talk/use-listen'
import { finishSpeech, holdSpeech, setClipboardText, spoken } from '../setup'
import { FakeRecognition, installRecognition, removeRecognition } from '../listen/fake-recognition'

// The microphone and suggested answers, driven through the real board.
//
// The microphone types what it hears at the caret, as a keyboard would, and the
// control after Speak asks for answers to whatever the message box holds. Most
// of what follows is about what must **not** happen: a machine offering words
// for somebody to say is one step from a machine deciding what they meant, so
// a suggestion is never spoken, is always one dwell from being undone, and
// nothing is sent anywhere that was not asked for.

let container: HTMLElement

const $ = <T extends Element = HTMLElement>(sel: string) => container.querySelector<T>(sel)
const $$ = <T extends Element = HTMLElement>(sel: string) => [...container.querySelectorAll<T>(sel)]

const settle = () => act(() => void vi.advanceTimersByTime(50))

let pointerAt = 0
function click(el: Element | null | undefined) {
  if (!el) throw new Error('tried to click something that is not rendered')
  pointerAt = (pointerAt + 200) % 1000
  fireEvent.pointerMove(document.body, { clientX: pointerAt, clientY: 300 })
  fireEvent.click(el)
  settle()
}

const STORE_KEY = 'dwellspeak_phrase_store_v2'
const BOARD = [{ id: 'custom-a', text: 'Apple', category: 'Sorted' }]

/** The board, with an Anthropic key unless a test says otherwise. It opens with auto-speak on. */
function renderApp(settings: Record<string, unknown> = {}, { key = 'sk-ant-test' }: { key?: string } = {}) {
  if (key) saveReplyKey(key)
  localStorage.setItem('dwellspeak_user', JSON.stringify({ name: 'Guest', email: '', provider: 'guest' }))
  localStorage.setItem('dwellspeak_settings', JSON.stringify({ autoSpeak: false, ...settings }))
  localStorage.setItem(STORE_KEY, JSON.stringify({ custom: BOARD }))
  container = render(<App />).container
  settle()
}

const openSettings = () => {
  click($$('.icon-btn').find(b => (b.getAttribute('aria-label') ?? '').includes('menu')))
  click($$('.nav-item').find(n => n.getAttribute('aria-label') === 'Settings'))
}
const answersRow = () => $$('.setting-row').find(r => r.textContent?.includes('Suggested answers'))!
const typeKey = (key: string) =>
  fireEvent.change(answersRow().querySelector('input[aria-label="Suggested answers API key"]')!, {
    target: { value: key },
  })

const micBtn = () => $('.listen-toggle')
/** Rests on the microphone, and waits out the pause after choosing. */
const toggleMic = () => {
  click(micBtn())
  act(() => void vi.advanceTimersByTime(1100))
}
const micOn = () => micBtn()?.getAttribute('aria-pressed') === 'true'
/** Auto-speak off, which is edit mode: the box is then the phrase being written. */
const editMode = () => {
  click($('.autospeak-toggle'))
  act(() => void vi.advanceTimersByTime(1100))
}
const messageBox = () => $<HTMLTextAreaElement>('.text-display')!
const toast = () => $('.toast')?.textContent ?? ''
const byLabel = (label: string | RegExp) =>
  $$('[aria-label]').find(b => {
    const said = b.getAttribute('aria-label') ?? ''
    return typeof label === 'string' ? said === label : label.test(said)
  })
const suggestBtn = () => byLabel(/^Suggest answers/)
const speakBtn = () => byLabel(/^Speak( and save)?$/)

/** Words in the box, as typed — the message, or in edit mode the phrase being written. */
const write = (text: string) => {
  fireEvent.change(messageBox(), { target: { value: text } })
  settle()
}

/** The recogniser hears this much of the session so far. */
const hears = (transcript: string, isFinal = true) => {
  act(() => FakeRecognition.last!.say({ transcript, isFinal }))
  settle()
}

const answerCells = () => $$('.phrase-cell').map(c => c.textContent ?? '')
const answerTab = () => $$('.filter-tab').find(t => (t.textContent ?? '').startsWith('Answers'))
const waitingLine = () => $('.grid-empty.is-busy')
const chooseAnswer = (text: string) => click($$('.phrase-cell').find(c => c.textContent === text))

/** The question written into the box, and answers to it asked for by the control after Speak. */
async function ask(question: string) {
  write(question)
  click(suggestBtn())
  await act(async () => {})
  settle()
}

const answers = (body: unknown, status = 200) =>
  vi.fn(
    async () => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }),
  )
const suggests = (text: string) => answers({ content: [{ type: 'text', text }] })
const answered = (text: string) =>
  new Response(JSON.stringify({ content: [{ type: 'text', text }] }), {
    headers: { 'content-type': 'application/json' },
  })
const bodyOf = (fetcher: { mock: { calls: unknown[][] } }, call: number) =>
  JSON.parse(String((fetcher.mock.calls[call] as [string, RequestInit])[1].body)) as {
    model: string
    messages: { role: string; content: string }[]
    system: { text: string; cache_control?: unknown }[]
  }

beforeEach(() => {
  vi.useFakeTimers()
  installRecognition()
  // Nothing here reaches Anthropic unless a test puts its own answer in place.
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))),
  )
})
afterEach(() => {
  vi.useRealTimers()
  removeRecognition()
})

describe('the microphone', () => {
  it('sits first among the modes in the message card’s row', () => {
    renderApp()
    expect($('.message-wrap .tools-modes > .topbar-listen:first-child .listen-toggle')).not.toBeNull()
    expect($('.topbar-modes .listen-toggle')).toBeNull()
  })

  /**
   * **A guide that names a button has to show it.** The guide draws the same
   * glyph wherever it says `:listen:` — a microphone, where it was a question
   * mark while the control opened a box of its own.
   */
  it('draws the glyph the guide shows for it, a microphone', () => {
    renderApp()
    const drawn = micBtn()!.querySelector('svg')!.outerHTML
    const Guide = PROSE_ICONS.listen!
    expect(drawn).toBe(render(<Guide />).container.querySelector('svg')!.outerHTML)
    const Mic = PROSE_ICONS.mic!
    expect(drawn).toBe(render(<Mic />).container.querySelector('svg')!.outerHTML)
  })

  // A button that does nothing is worse than no button.
  it('is not drawn at all where the browser cannot listen', () => {
    removeRecognition()
    renderApp()
    expect(micBtn()).toBeNull()
  })

  it('starts listening when it is turned on, says so, and stops when it is turned off', () => {
    renderApp()
    toggleMic()
    expect(FakeRecognition.last!.started).toBe(true)
    expect(micOn()).toBe(true)
    expect(toast()).toMatch(/^Listening/)

    toggleMic()
    expect(FakeRecognition.last!.stopped).toBe(true)
    expect(micOn()).toBe(false)
    expect(toast()).toBe('Stopped listening')
  })

  it('listens in the language the board is spoken in', () => {
    renderApp({ language: 'es-MX' })
    toggleMic()
    expect(FakeRecognition.last!.lang).toBe('es-MX')
  })

  // The microphone is for writing, and writing needs no account of anybody's.
  it('listens with no Anthropic key set up', () => {
    renderApp({}, { key: '' })
    toggleMic()
    hears('Are you warm enough')
    expect(messageBox().value).toBe('Are you warm enough')
  })

  // Brighter once sound is coming in, which is later than being turned on.
  it('says when sound is actually coming in', () => {
    renderApp()
    toggleMic()
    expect(micBtn()!.classList.contains('is-hearing')).toBe(false)
    act(() => FakeRecognition.last!.soundStarts())
    expect(micBtn()!.classList.contains('is-hearing')).toBe(true)
    act(() => FakeRecognition.last!.soundEnds())
    expect(micBtn()!.classList.contains('is-hearing')).toBe(false)
  })

  /**
   * **Nothing about the board changes**: it does not empty the box, turn off
   * auto-speak or please, or open anything — it is one more way of writing.
   */
  it('changes nothing about the board when it is turned on or off', () => {
    renderApp({ autoSpeak: true, please: true })
    write('half a thought')
    toggleMic()
    toggleMic()
    expect(messageBox().value).toBe('half a thought')
    expect($('.autospeak-toggle')!.getAttribute('aria-pressed')).toBe('true')
    expect($('.please-toggle')!.getAttribute('aria-pressed')).toBe('true')
  })

  it('turns off when the board rests', () => {
    renderApp()
    toggleMic()
    const rest = $('.rest-edge')!
    fireEvent.pointerEnter(rest)
    act(() => void vi.advanceTimersByTime(3000))
    expect($('.resting'), 'the board did not rest, so this proves nothing').not.toBeNull()
    expect(FakeRecognition.last!.stopped).toBe(true)
    expect(micOn()).toBe(false)
  })

  /**
   * The worst version of this feature is a microphone held open by a component
   * nobody can see.
   */
  it('stops listening when the screen goes', () => {
    renderApp()
    toggleMic()
    cleanup()
    expect(FakeRecognition.last!.stopped).toBe(true)
  })
})

describe('what the microphone hears', () => {
  it('is typed into the message box as it arrives, the guesses written over as they settle', () => {
    renderApp({ autoSpeak: true })
    toggleMic()
    hears('are you', false)
    expect(messageBox().value).toBe('Are you')
    hears('are you comfortable', false)
    hears('are you comfortable there', true)
    expect(messageBox().value, 'a guess was left behind its revision').toBe('Are you comfortable there')
  })

  it('goes in at the caret, a space between it and the word before', () => {
    renderApp({ autoSpeak: true })
    write('Tea or coffee')
    messageBox().focus()
    messageBox().setSelectionRange(3, 3)
    toggleMic()
    hears('and milk')
    expect(messageBox().value).toBe('Tea and milk or coffee')
  })

  // A sentence begun by the microphone starts with a capital, as one typed would.
  it('starts a sentence with a capital, and carries one on without', () => {
    renderApp({ autoSpeak: true })
    write('Hello.')
    messageBox().focus()
    messageBox().setSelectionRange(6, 6)
    toggleMic()
    hears('how are you')
    expect(messageBox().value).toBe('Hello. How are you')
  })

  /**
   * **On until it is turned off.** A recogniser stops by itself at a pause, and
   * somebody dictating has not finished because the room went quiet — so the
   * microphone listens again, and what it hears next goes after what it heard.
   */
  it('listens again after a pause, and carries on where it left off', () => {
    renderApp({ autoSpeak: true })
    toggleMic()
    hears('are you warm')
    const first = FakeRecognition.last!
    act(() => first.finish())
    settle()
    expect(FakeRecognition.last, 'it stopped listening at the first pause').not.toBe(first)
    expect(micOn()).toBe(true)

    hears('or cold')
    expect(messageBox().value).toBe('Are you warm or cold')
  })

  // A silence is not a failure to somebody who has not started talking yet.
  it('says nothing about a silence, and listens again', () => {
    renderApp()
    toggleMic()
    const first = FakeRecognition.last!
    act(() => void vi.advanceTimersByTime(5000))
    act(() => first.fail('no-speech'))
    settle()
    expect(FakeRecognition.last).not.toBe(first)
    expect(micOn()).toBe(true)
    expect(toast()).not.toMatch(/Nothing was heard/)
  })

  /**
   * **A recogniser that ends as soon as it starts is not a quiet room**, and
   * starting it again for ever would be a loop with a microphone in it.
   */
  it('turns off and says so when the recogniser keeps ending at once', () => {
    renderApp()
    click(micBtn())
    for (let i = 0; i < 3; i++) {
      act(() => FakeRecognition.last!.finish())
      settle()
    }
    expect(micOn()).toBe(false)
    expect(toast()).toBe('The microphone stopped')
    expect(FakeRecognition.made).toBe(3)
  })

  it('turns off and says so when the microphone is refused, and keeps the board working', () => {
    renderApp()
    toggleMic()
    act(() => FakeRecognition.last!.fail('not-allowed'))
    settle()

    expect(micOn()).toBe(false)
    expect(toast()).toMatch(/allow it for Peri/i)
    expect(FakeRecognition.made, 'it listened again after a refusal').toBe(1)
    const cell = $$('.phrase-cell')[0]!
    click(cell)
    expect(messageBox().value).toBe(cell.textContent)
  })

  /**
   * **Typed over by hand, it does not write over what was typed.** What it
   * hears next goes in at the caret, and nothing it wrote already is written a
   * second time.
   */
  it('leaves what was typed over it alone, and goes on at the caret', () => {
    renderApp({ autoSpeak: true })
    toggleMic()
    hears('are you warm', false)
    write('Are you cold')
    messageBox().focus()
    messageBox().setSelectionRange(12, 12)
    hears('are you warm enough', false)
    expect(messageBox().value).toBe('Are you cold enough')
  })

  // What is selected is what the words go in place of, as a key typed would.
  it('goes in place of what is selected', () => {
    renderApp({ autoSpeak: true })
    write('Tea or coffee')
    messageBox().focus()
    messageBox().setSelectionRange(4, 6)
    toggleMic()
    hears('and')
    expect(messageBox().value).toBe('Tea and coffee')
  })

  /**
   * **Into whatever field has the caret**, as Peri's own keyboard types — a
   * link's text here — and the message box only where nothing else has it.
   */
  it('types into another field that has the caret', () => {
    renderApp({ autoSpeak: true })
    write('See [here](https://example.com)')
    const text = document.querySelector<HTMLInputElement>('input[aria-label="Link text"]')!
    text.focus()
    text.setSelectionRange(text.value.length, text.value.length)
    toggleMic()
    hears('and there')
    expect(messageBox().value).toBe('See [here and there](https://example.com)')
  })

  // In edit mode the box is the phrase being written, and it is typed into that.
  it('types into the phrase being written in edit mode', () => {
    renderApp()
    editMode()
    toggleMic()
    hears('my new phrase')
    expect(messageBox().value).toBe('My new phrase')
    expect(byLabel('Save phrase')).toBeDefined()
  })

  /**
   * **Deaf while Peri speaks.** A microphone left open would write Peri's own
   * voice into the box it was just said from.
   */
  it('stops while anything is said, and listens again when it ends', () => {
    holdSpeech()
    renderApp({ autoSpeak: true })
    toggleMic()
    const before = FakeRecognition.last!
    write('Hello there')
    click(speakBtn())
    expect(spoken).toEqual(['Hello there'])
    expect(before.stopped, 'listening to its own voice').toBe(true)
    const made = FakeRecognition.made

    act(() => finishSpeech())
    settle()
    expect(FakeRecognition.made).toBe(made + 1)
    expect(FakeRecognition.last!.started).toBe(true)
    expect(micOn()).toBe(true)
  })

  it('is never sent anywhere by being heard', async () => {
    const fetcher = suggests('I am, thank you')
    vi.stubGlobal('fetch', fetcher)
    renderApp()
    toggleMic()
    hears('are you comfortable')
    act(() => FakeRecognition.last!.finish())
    settle()
    await act(async () => {})
    expect(fetcher, 'a question went off to be answered without anybody asking').not.toHaveBeenCalled()
  })
})

describe('the suggest answers control', () => {
  it('is after Speak once there are words, and not before', () => {
    renderApp({ autoSpeak: true })
    expect(suggestBtn()).toBeUndefined()
    write('Do you want tea?')
    const actions = [...$('.topbar-actions')!.querySelectorAll('[aria-label]')].map(b =>
      b.getAttribute('aria-label'),
    )
    expect(actions).toEqual(['Speak', 'Suggest answers to this, onto the board'])
  })

  it('is after Save and Speak in edit mode', () => {
    renderApp()
    editMode()
    write('Do you want tea?')
    const actions = [...$('.topbar-actions')!.querySelectorAll('[aria-label]')].map(b =>
      b.getAttribute('aria-label'),
    )
    expect(actions).toEqual(['Save phrase', 'Speak and save', 'Suggest answers to this, onto the board'])
  })

  it('is not there without a key, and nothing is asked', () => {
    renderApp({}, { key: '' })
    write('Do you want tea?')
    expect(suggestBtn()).toBeUndefined()
  })

  it('fills the board with answers to what the box holds, and leaves the box alone', async () => {
    const fetcher = suggests('I am, thank you\nA bit cold\nCould I have a blanket?')
    vi.stubGlobal('fetch', fetcher)
    renderApp()

    await ask('Are you comfortable')

    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(bodyOf(fetcher, 0).messages.at(-1)!.content).toBe('Someone just asked me: Are you comfortable')
    expect(answerCells()).toEqual(['I am, thank you', 'A bit cold', 'Could I have a blanket?'])
    const order = $$('.filter-tab[role="tab"]').map(t => (t.textContent ?? '').replace(/\d+$/, '').trim())
    expect(order.slice(0, 3)).toEqual(['Translations', 'Answers', 'Library'])
    expect(messageBox().value, 'an answer landed in the box by itself').toBe('Are you comfortable')
  })

  it('asks about the words as they read, not as they are marked up', async () => {
    const fetcher = suggests('Yes')
    vi.stubGlobal('fetch', fetcher)
    renderApp({ autoSpeak: true })
    await ask('Is **this** the one?')
    expect(bodyOf(fetcher, 0).messages.at(-1)!.content).toBe('Someone just asked me: Is this the one?')
  })

  it('draws no more than twenty of them', async () => {
    vi.stubGlobal('fetch', suggests([...Array(30)].map((_, i) => `Answer ${i}`).join('\n')))
    renderApp()
    await ask('Are you comfortable')
    expect(answerCells()).toHaveLength(20)
  })

  /**
   * **Choosing one puts it in place of the question**, and another answer
   * replaces it rather than piling up.
   */
  it('puts the one chosen in place of the question, and the next in place of that', async () => {
    vi.stubGlobal('fetch', suggests('I am, thank you\nA bit cold'))
    renderApp({ autoSpeak: true })
    await ask('Are you comfortable')

    chooseAnswer('I am, thank you')
    expect(messageBox().value).toBe('I am, thank you')
    expect(answerCells(), 'the other answers went away').toEqual(['I am, thank you', 'A bit cold'])

    chooseAnswer('A bit cold')
    expect(messageBox().value, 'the second was added to the first').toBe('A bit cold')
  })

  it('puts one in place of the phrase being written, in edit mode', async () => {
    vi.stubGlobal('fetch', suggests('Tea please'))
    renderApp()
    editMode()
    await ask('Tea or coffee?')
    chooseAnswer('Tea please')
    expect(messageBox().value).toBe('Tea please')
  })

  /**
   * **Never spoken**, however it was asked for — and with auto-speak on, every
   * other cell is said the moment it is rested on.
   */
  it('speaks none of them, and not the one chosen either, with auto-speak on', async () => {
    vi.stubGlobal('fetch', suggests('I am, thank you\nA bit cold'))
    renderApp({ autoSpeak: true })
    await ask('Are you comfortable')
    expect(spoken).toEqual([])
    chooseAnswer('I am, thank you')
    expect(spoken, 'a machine’s words were spoken by the dwell that chose them').toEqual([])
  })

  it('counts none of them towards how much a phrase is used', async () => {
    vi.stubGlobal('fetch', suggests('Tea please'))
    renderApp()
    await ask('Do you want tea or coffee?')
    chooseAnswer('Tea please')
    expect(JSON.parse(localStorage.getItem('peri_usage') ?? '{}')).toEqual({})
  })

  it('says the answers are coming, on the board they are coming to', async () => {
    let answer: () => void = () => {}
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<Response>(resolve => (answer = () => resolve(answered('I am, thank you'))))),
    )
    renderApp()
    write('Are you comfortable')
    click(suggestBtn())
    act(() => void vi.advanceTimersByTime(300))
    expect(waitingLine()?.textContent).toMatch(/answers/i)
    expect(suggestBtn()!.hasAttribute('disabled'), 'asked twice while waiting').toBe(true)

    await act(async () => answer())
    settle()
    expect(waitingLine()).toBeNull()
    expect(answerCells()).toEqual(['I am, thank you'])
  })

  it('hides the last ones while newer ones are asked for, and puts them back if none come', async () => {
    let refuse: () => void = () => {}
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(answered('I am, thank you\nA bit cold'))
        .mockImplementationOnce(
          () => new Promise((_, reject) => (refuse = () => reject(new TypeError('offline')))),
        ),
    )
    renderApp()
    await ask('Are you comfortable')

    write('Are you warm enough')
    click(suggestBtn())
    expect(answerCells(), 'answers to the last question stood in for the new ones').toEqual([])

    await act(async () => refuse())
    settle()
    expect(answerCells()).toEqual(['I am, thank you', 'A bit cold'])
  })

  // The answers stay until newer ones replace them, whatever happens to the box.
  it('keeps them once the box is emptied or changed', async () => {
    vi.stubGlobal('fetch', suggests('I am, thank you'))
    renderApp({ autoSpeak: true })
    await ask('Are you comfortable')
    write('Something else')
    write('')
    expect(answerCells()).toEqual(['I am, thank you'])
  })

  it('says so when the service will not answer, leaves the box alone, and goes back where it was', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')))
    renderApp()
    click($$('.filter-tab').find(t => t.textContent === 'Sorted'))
    await ask('Do you want tea?')

    expect(toast()).toMatch(/could not reach/i)
    expect(messageBox().value).toBe('Do you want tea?')
    expect(answerTab(), 'a failure left a tab with nothing behind it').toBeUndefined()
    expect($('.filter-tab.active')?.textContent).toBe('Sorted')
  })

  /**
   * **A key Anthropic turns away takes the control away** until the key
   * changes, and says what to check and where.
   */
  it('goes, and says why, when the key is not accepted — until another is set', async () => {
    vi.stubGlobal('fetch', answers({ error: {} }, 401))
    renderApp()
    await ask('Do you want tea?')

    expect(toast()).toBe(KEY_REFUSED)
    expect(suggestBtn(), 'still offered on a key that will not work').toBeUndefined()

    vi.stubGlobal('fetch', answers({ data: [] }))
    openSettings()
    click(answersRow().querySelector('[aria-label="Remove"]'))
    typeKey('sk-ant-another')
    click(answersRow().querySelector('[aria-label="Save"]'))
    await act(async () => {})
    settle()
    click(byLabel('Back'))
    act(() => void vi.advanceTimersByTime(1100))
    expect(suggestBtn()).toBeDefined()
  })

  /**
   * **Twenty cells land under a pointer that has not moved**, and nothing may
   * be chosen until the gaze moves.
   */
  it('refuses the answer that lands under a motionless pointer', async () => {
    let answer: () => void = () => {}
    vi.stubGlobal(
      'fetch',
      vi.fn(
        () => new Promise<Response>(resolve => (answer = () => resolve(answered('I am, thank you\nA bit cold')))),
      ),
    )
    renderApp({ autoSpeak: true })
    write('Are you comfortable')
    click(suggestBtn())
    fireEvent.pointerMove(document.body, { clientX: 900, clientY: 500 })
    await act(async () => answer())
    settle()

    fireEvent.pointerEnter($$('.phrase-cell')[0])
    act(() => void vi.advanceTimersByTime(2000))
    expect(messageBox().value, 'an answer chose itself under a resting gaze').toBe('Are you comfortable')

    fireEvent.pointerMove(document.body, { clientX: 640, clientY: 400 })
    chooseAnswer('A bit cold')
    expect(messageBox().value).toBe('A bit cold')
  })

  it('sends the board with the question, the same however it has been used since', async () => {
    const fetcher = suggests('I am, thank you')
    vi.stubGlobal('fetch', fetcher)
    renderApp({ autoSpeak: true })
    const boardSent = (call: number) => bodyOf(fetcher, call).system.find(b => b.cache_control)?.text ?? ''

    await ask('Are you comfortable')
    const first = boardSent(0)
    expect(first.split('\n')).toContain('Apple')
    expect(first.split('\n')).toContain("I'm in pain")

    // An empty box, or the grid is narrowed to the question's last word.
    write('')
    click($$('.filter-tab').find(t => t.textContent === 'Sorted'))
    click($$('.phrase-cell').find(c => c.textContent === 'Apple'))
    expect(spoken).toContain('Apple')

    await ask('Anything else?')
    expect(boardSent(1), 'the board moved with the grid').toBe(first)
  })

  it('is written by the model chosen in Settings', async () => {
    const fetcher = suggests('Tea please')
    vi.stubGlobal('fetch', fetcher)
    renderApp({ replyModel: 'claude-opus-5-5' })
    await ask('Do you want tea?')
    expect(bodyOf(fetcher, 0).model).toBe('claude-opus-5-5')
  })

  it('marks a model on a rest and keeps it only on Done', () => {
    renderApp()
    openSettings()
    click($('.reply-model-trigger'))
    const inDoc = (sel: string) => [...document.body.querySelectorAll<HTMLElement>(sel)]
    const warmest = () =>
      inDoc('.picker-tile').find(t => t.querySelector('.picker-tile-name')?.textContent === 'Warmest')
    const action = (label: string) =>
      inDoc('.picker-modal-actions .panel-btn').find(b => b.getAttribute('aria-label') === label)
    const stored = () => JSON.parse(localStorage.getItem('dwellspeak_settings') ?? '{}').replyModel

    const before = stored()
    click(warmest())
    expect(warmest()!.getAttribute('aria-selected')).toBe('true')
    expect(stored(), 'written before anybody said Done').toBe(before)
    click(action('Done'))
    expect(stored()).toBe('claude-fable-5-1')
  })

  it('leaves a gap to fill in, with the caret already in it', async () => {
    vi.stubGlobal('fetch', suggests('I took them at ___ this morning'))
    renderApp({ autoSpeak: true })
    await ask('When did you take your tablets?')
    expect($('.phrase-cell .phrase-slot.is-blank')).not.toBeNull()

    chooseAnswer('I took them at  this morning')
    act(() => void vi.advanceTimersByTime(50))
    expect(messageBox().value).toBe('I took them at  this morning')
    expect(messageBox().selectionStart).toBe(15)
  })

  /**
   * "Tea or coffee?" followed by "milk?" is one exchange, and what goes into
   * the record is the answer they took.
   */
  it('answers the next question alongside the answer that was taken', async () => {
    const fetcher = suggests('Tea please\nCoffee please')
    vi.stubGlobal('fetch', fetcher)
    renderApp()
    await ask('Tea or coffee?')
    chooseAnswer('Coffee please')
    await ask('Milk?')

    expect(bodyOf(fetcher, 1).messages.map(m => m.content)).toEqual([
      'Someone just asked me: Tea or coffee?',
      'Coffee please',
      'Someone just asked me: Milk?',
    ])
  })

  /**
   * **An answer kept is written down against the question it answered**, not
   * against a later one whose asking failed.
   */
  it('writes a kept answer down against the question it answered', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(answered('Tea please\nCoffee please'))
      .mockRejectedValueOnce(new TypeError('offline'))
      .mockResolvedValueOnce(answered('Yes please'))
    vi.stubGlobal('fetch', fetcher)
    renderApp()
    await ask('Tea or coffee?')
    await ask('Milk?')
    chooseAnswer('Coffee please')
    await ask('Milk?')

    expect(bodyOf(fetcher, 2).messages.map(m => m.content)).toEqual([
      'Someone just asked me: Tea or coffee?',
      'Coffee please',
      'Someone just asked me: Milk?',
    ])
  })

  it('carries nothing forward from a question nobody answered off the board', async () => {
    const fetcher = suggests('Tea please\nCoffee please')
    vi.stubGlobal('fetch', fetcher)
    renderApp()
    await ask('Tea or coffee?')
    await ask('Milk?')
    expect(bodyOf(fetcher, 1).messages.map(m => m.content)).toEqual(['Someone just asked me: Milk?'])
  })

  it('saves a key only once Anthropic has taken it', async () => {
    const began = Date.now()
    renderApp({}, { key: '' })
    openSettings()
    typeKey('sk-ant-wrong')
    const save = async () => {
      click(answersRow().querySelector('[aria-label="Save"]'))
      await act(async () => {})
      settle()
    }

    vi.stubGlobal('fetch', answers({ error: {} }, 401))
    await save()
    expect(answersRow().querySelector('[role="alert"]')?.textContent).toMatch(/did not accept/)
    expect(localStorage.getItem('peri_reply')).toBeNull()

    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')))
    await save()
    expect(answersRow().querySelector('[role="alert"]')?.textContent).toMatch(/Could not reach/)
    expect(localStorage.getItem('peri_reply')).toBeNull()

    const lists = answers({ data: [] })
    vi.stubGlobal('fetch', lists)
    await save()
    expect(localStorage.getItem('peri_reply')).toBe('sk-ant-wrong')
    const at = Number(localStorage.getItem('peri_reply_at'))
    expect(at).toBeGreaterThanOrEqual(began)
    expect(at).toBeLessThanOrEqual(Date.now())
    expect(String((lists.mock.calls[0] as unknown as [string])[0])).toContain('/v1/models')
  })

  // **Paste goes into the field with the caret**, and the answers are asked
  // about whatever is then in the box.
  it('asks about a question pasted into the box', async () => {
    const fetcher = suggests('Yes')
    vi.stubGlobal('fetch', fetcher)
    renderApp({ autoSpeak: true })
    setClipboardText('Do you want tea?')
    click(byLabel('Paste from clipboard'))
    await act(async () => {
      await Promise.resolve()
      vi.advanceTimersByTime(50)
    })
    click(suggestBtn())
    await act(async () => {})
    expect(bodyOf(fetcher, 0).messages.at(-1)!.content).toBe('Someone just asked me: Do you want tea?')
  })
})

/**
 * **Three seconds is a long silence with somebody standing in front of you.**
 * The board fills it, once, while the answers are still on their way.
 */
describe('what the board says while a reply is being written', () => {
  const heldReply = () => {
    let answer!: (text: string) => void
    vi.stubGlobal(
      'fetch',
      vi.fn(
        () =>
          new Promise<Response>(resolve => {
            answer = text => resolve(answered(text))
          }),
      ),
    )
    renderApp()
    write('Are you comfortable')
    click(suggestBtn())
    return { answer: () => answer('I am, thank you') }
  }
  const waitOut = (ms: number) => act(() => void vi.advanceTimersByTime(ms))

  it('apologises out loud once the wait is longer than three seconds', () => {
    heldReply()
    expect(spoken).toEqual([])
    waitOut(WAITING_MS + 100)
    expect(spoken).toHaveLength(1)
    expect(SHIPPED_APOLOGIES.map(a => a.replace(/\.$/, ''))).toContain(spoken[0])
  })

  it('says it once, however long the wait goes on', () => {
    heldReply()
    waitOut(WAITING_MS * 5)
    expect(spoken).toHaveLength(1)
  })

  it('says nothing at all when the answers come back in time', async () => {
    const held = heldReply()
    waitOut(WAITING_MS - 500)
    await act(async () => held.answer())
    waitOut(WAITING_MS * 2)
    expect(spoken).toEqual([])
    expect(answerCells()).toEqual(['I am, thank you'])
  })

  it('is not treated as something the person said', () => {
    heldReply()
    waitOut(WAITING_MS + 100)
    expect(spoken).toHaveLength(1)
    expect(JSON.parse(localStorage.getItem('peri_usage') ?? '{}')).toEqual({})
    expect(JSON.parse(localStorage.getItem('peri_reply_context') ?? '[]')).toEqual([])
  })

  it('asks for more of them once it has said one', () => {
    heldReply()
    const asked = () => (fetch as unknown as { mock: { calls: [string, RequestInit][] } }).mock.calls
    expect(asked()).toHaveLength(1)
    waitOut(WAITING_MS + 100)
    expect(asked()).toHaveLength(2)
    const body = JSON.parse(String(asked()[1][1].body)) as { system?: unknown; messages: { content: string }[] }
    expect(body.system).toBeUndefined()
    expect(body.messages[0].content).toMatch(/apolog/i)
  })

  it('writes down what it said, so the next wait is different words', () => {
    heldReply()
    waitOut(WAITING_MS + 100)
    const said = JSON.parse(localStorage.getItem('peri_apologies') ?? '{}') as { said: { text: string }[] }
    expect(said.said.map(s => s.text.replace(/\.$/, ''))).toEqual(spoken)
  })
})

describe('the answers last offered, across a reload', () => {
  const HOUR = 60 * 60 * 1000
  const reopen = () => {
    cleanup()
    renderApp()
  }
  const answeredOnce = async () => {
    vi.stubGlobal('fetch', suggests('I am, thank you\nA bit cold'))
    renderApp()
    await ask('Are you comfortable')
    expect(answerCells()).toEqual(['I am, thank you', 'A bit cold'])
  }

  it('keeps them across Peri being closed and opened again, without going to them', async () => {
    await answeredOnce()
    reopen()
    expect($('.filter-tab.active')?.textContent).toBe('Library')
    click(answerTab())
    expect(answerCells()).toEqual(['I am, thank you', 'A bit cold'])
  })

  it('writes one chosen after a reload down against the question it answered', async () => {
    await answeredOnce()
    reopen()
    click(answerTab())
    chooseAnswer('A bit cold')
    expect(loadReplyContext().map(t => [t.question, t.reply])).toEqual([['Are you comfortable', 'A bit cold']])
  })

  it('forgets them after a day, even on a board nobody reloads', async () => {
    await answeredOnce()
    act(() => void vi.advanceTimersByTime(24 * HOUR - 60_000))
    expect(answerTab()).toBeDefined()
    act(() => void vi.advanceTimersByTime(60_000))
    expect(answerTab()).toBeUndefined()
    expect(localStorage.getItem('peri_answers')).toBeNull()
  })

  it('counts their day from when they arrived, not from the reload', () => {
    saveAnswers({ at: Date.now() - 23 * HOUR, question: 'Are you comfortable', replies: ['I am, thank you'] })
    renderApp()
    expect(answerTab()).toBeDefined()
    act(() => void vi.advanceTimersByTime(HOUR))
    expect(answerTab()).toBeUndefined()
  })

  it('brings nothing back that is a day old', () => {
    saveAnswers({ at: Date.now() - 25 * HOUR, question: 'Yesterday', replies: ['Long ago'] })
    renderApp()
    expect(answerTab()).toBeUndefined()
  })

  it('brings nothing back without a key', () => {
    saveAnswers({ at: Date.now(), question: 'Are you comfortable', replies: ['I am, thank you'] })
    renderApp({}, { key: '' })
    expect(answerTab()).toBeUndefined()
  })

  it("goes with today's conversation, from the Settings row", async () => {
    await answeredOnce()
    openSettings()
    click(answersRow().querySelector('[aria-label="Forget today\'s conversation"]'))
    expect(answerTab()).toBeUndefined()
    expect(localStorage.getItem('peri_answers')).toBeNull()
  })

  it('goes with the key', async () => {
    await answeredOnce()
    openSettings()
    click(answersRow().querySelector('[aria-label="Remove"]'))
    expect(answerTab()).toBeUndefined()
    expect(localStorage.getItem('peri_answers')).toBeNull()
  })
})

/**
 * **An appointment on an answer, made only by saying it.** The cell says what
 * it is, choosing it says it will be made when it is said, and Speak — and
 * nothing else — makes it.
 */
describe('an answer that carries an appointment', () => {
  const ANTHROPIC = 'https://api.anthropic.com/v1/messages'
  const EVENTS_API = 'https://www.googleapis.com/calendar/v3/calendars/primary/events'
  const DINNER =
    'Yes, I would love to {"calendar":"add","title":"Dinner with Sam","start":"2026-12-04T19:00","end":"2026-12-04T21:00"}'

  function services() {
    const fetcher = vi.fn(async (url: string, _init?: RequestInit) => {
      const json = (body: unknown) =>
        new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } })
      if (url === ANTHROPIC) return json({ content: [{ type: 'text', text: `${DINNER}\nNo thank you` }] })
      if (url === '/api/google-token') return json({ access_token: 'access', expires_in: 3599, scope: '' })
      return json({ id: 'new' })
    })
    vi.stubGlobal('fetch', fetcher)
    return () => fetcher.mock.calls.filter(([url, init]) => url.startsWith(EVENTS_API) && init?.method === 'POST')
  }

  async function offered() {
    saveCalendarGrant({ refreshToken: 'refresh', scope: 'openid https://www.googleapis.com/auth/calendar.events' })
    const added = services()
    renderApp()
    await ask('Dinner on Friday at seven?')
    return added
  }
  const cell = () => $$('.phrase-cell').find(c => (c.textContent ?? '').startsWith('Yes, I would love to'))!
  const speak = async () => {
    click(speakBtn())
    await act(async () => {})
  }

  it('says on its cell what it would do, and nothing is done by choosing it', async () => {
    const added = await offered()
    expect(cell().querySelector('.phrase-cell-text')!.textContent).toBe('Yes, I would love to')
    expect(cell().querySelector('.phrase-cell-detail')!.textContent).toBe(
      'Adds to your calendar: Dinner with Sam, Fri 4 Dec, 19:00 to 21:00',
    )
    click(cell())
    expect(messageBox().value).toBe('Yes, I would love to')
    expect(toast()).toMatch(/^Adds to your calendar: Dinner with Sam.* — when you say it$/)
    await act(async () => {})
    expect(added()).toHaveLength(0)
  })

  it('is made when it is said, once, and said done', async () => {
    const added = await offered()
    click(cell())
    await speak()
    expect(spoken.at(-1)).toBe('Yes, I would love to')
    expect(added()).toHaveLength(1)
    expect(JSON.parse(String(added()[0][1]!.body))).toMatchObject({ summary: 'Dinner with Sam' })
    expect(toast()).toBe('Added to your calendar: Dinner with Sam, Fri 4 Dec, 19:00 to 21:00')

    act(() => void vi.advanceTimersByTime(1100))
    await speak()
    expect(added()).toHaveLength(1)
  })

  it('is not made once its words are changed', async () => {
    const added = await offered()
    click(cell())
    write('Yes, but at eight')
    await speak()
    expect(added()).toHaveLength(0)
  })
})
