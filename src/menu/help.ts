// User guide shown under Menu → Help.
//
// Kept as data rather than markup so it stays readable, stays testable, and can
// be translated later without touching the component.
//
// Written for two readers at once: the person using the app, and whoever helps
// them set it up. Short sentences, plain words, no jargon — someone may be
// reading this while tired, and every screenful costs them dwell time.

import { type ProseBlock, type ProseSection, list, text } from '../core/prose'

export type HelpBlock = ProseBlock
export type HelpSection = ProseSection

export const HELP_SECTIONS: ProseSection[] = [
  // First, and the one the guide opens on. Somebody arriving here is usually
  // looking for one thing; this says what the screen is made of so they know
  // which heading below to open.
  {
    title: 'Overview',
    blocks: [
      text(
        'Peri is a board of phrases you speak with, and it opens ready to talk. Rest the pointer on a phrase and it is said straight away, because :auto-speak: is on every time Peri is opened. Nothing needs a click.',
      ),
      text(
        'To build a longer message first, turn :auto-speak: off: that is edit mode. Then each phrase you rest on goes into the message box at the top, where the caret is, and :speak: says the whole of it.',
      ),
      text('The screen has three parts:'),
      list(
        'The message box across the top, with its controls inside it.',
        'The category tabs, and below them the grid of phrases, with two arrows floating over its last column for moving through it. A long phrase is cut short in its cell, ending in …; the one under the pointer grows, as the Dock does, and shows the whole of it in larger words.',
        'The blue bar at the bottom, for the things that cannot wait.',
      ),
      text(
        'Everything the message box needs is inside it — in a row along its top, and on the line you write on under that:',
      ),
      list(
        'At the far left of the top row: :copy: and :paste:, then :undo: and :redo:, which take back the last change you made to the board and make it again. A phone has none of these: press and hold in the box to copy or paste.',
        'In the middle of the top row: :listen:, which types what the microphone hears where the caret is, then :auto-speak:, lit while it is on and edit mode while it is off — then :please:, and :present: on a computer or tablet.',
        'At the right of the top row, on a wide screen: the language and the voice.',
        'At the left end of the line: :clear:, which empties the box — and afterwards offers :undo:.',
        'Right after the last word you write: :speak:, filled in green, because it is the one the whole board exists to reach. It is there once there is something in the box, and moves along as the words do.',
        'On a phone the top row is the modes and :menu: alone, and the language and the voice go on a row under them in edit mode.',
      ),
      text(
        'In the upper right corner, :menu: opens :settings: Settings, :aliases: Aliases, :backup: Backup & sharing, :help: Help — this guide — :notes: Release notes, what changed in each version, and :sign-out: Sign out.',
      ),
      text(
        'If you turn on Peri’s keyboard in Settings, :keyboard: right after :present: draws a keyboard, for a device that has none you can rest on. It is lit while the keyboard is up, and the keyboard steps aside while nothing on screen can be typed into.',
      ),
    ],
  },
  // Straight after the overview, and so second, third and fourth in Getting
  // started's outline: how to stop the board answering, the mode it opens in,
  // and the bar for what cannot wait — what somebody new to it needs before
  // anything else.
  {
    title: 'Pausing',
    blocks: [
      text(
        'Rest on the left edge of the phrases — a thin strip down the left side of the table — and dwelling switches off everywhere else. It fills with gold as you rest on it. Clicking it does the same. Use it to look at the screen, or away from it, without choosing anything.',
      ),
      text(
        'While paused, that edge is wider and gold and says Paused, and nothing else answers to a rest — the blue bar included — so nothing can be said by accident. The rest of the screen stays as it was, so it can be read. Rest on the edge again to switch dwelling back on.',
      ),
      text(
        'After pausing or resuming, move the pointer off the edge and back before it answers again, so a gaze that stays put does not switch straight back.',
      ),
      text(
        'While paused, the keyboard your phone or browser brings up goes away, and does not come back until you resume.',
      ),
    ],
  },
  {
    title: 'Speaking straight away',
    blocks: [
      text(
        ':auto-speak: in the middle of the message box says Peri is in auto-speak. It is on every time Peri is opened, so the board can always talk straight away.',
      ),
      text(
        'With auto-speak on, every phrase you choose is spoken the moment you choose it. This suits quick back-and-forth conversation.',
      ),
      text(
        'The phrase also goes into the message box as it was written, in place of what was there, and is selected. Type and your words replace it; :copy: copies it, and :speak: says it again in the same voice and language.',
      ),
      text(':auto-speak: moves between two ways of working:'),
      list(
        'Lit, auto-speak — a phrase is spoken the moment you choose it.',
        'Not lit, edit mode — a phrase you choose goes into the box: into an empty box it opens to be reworded, and into one with words in it, it goes in where the caret is.',
      ),
      text(
        'One of the two is always on, so there is no separate button for edit mode: turning :auto-speak: off is turning edit mode on, and turning it back on leaves edit mode.',
      ),
      text(
        'Switching between them never changes what is in the message box or which phrases are showing. Leaving edit mode keeps what you wrote in the box as your message.',
      ),

      text(
        'While Peri is speaking, a red :stop: bar comes down over the top row of buttons and leaves the words in sight. Rest on it to stop. Until the words end, nothing else answers and the phrases are dimmed. The blue emergency bar still works: an emergency phrase stops what is playing and is said straight away.',
      ),
    ],
  },
  {
    title: 'Emergency phrases',
    blocks: [
      text('The blue bar along the bottom is always there, on every screen.'),
      text(
        'On a narrow screen its buttons may be too small for their words. Rest on one, and its words show whole and large in the middle of the phrases.',
      ),
      text(
        'Resting on one speaks it immediately. Only in edit mode with nothing in the box does it open instead, to be changed.',
      ),
      text(
        ':add:, right after the last button, adds one in either mode: type its words and choose Save. Changing, moving and deleting them are under Changing the phrases.',
      ),
      text(
        'They take the phrase dwell time, like the phrases in the grid, so they are no easier to trigger by accident than any other phrase.',
      ),
    ],
  },
  {
    title: 'How selecting works',
    blocks: [
      text(
        'Peri is operated by resting, not clicking. Move the pointer onto a button and hold it still. A bar fills to show the button is being chosen, and it activates when the bar completes.',
      ),
      text('Move away before the bar fills and nothing happens, so a wrong turn costs you nothing.'),
      text('Clicking, tapping and the keyboard all work too, if any of those are easier for you.'),
      text(
        'After something is chosen, Peri lets a second go by before it answers again. Clicking twice, or resting on the next button straight away, does not choose a second thing by accident.',
      ),
      list(
        'A rest begun in that second is not lost: its bar starts filling as soon as the second is over.',
        'A button that keeps going while you rest on it, such as a scroll arrow, carries on as usual.',
        'Change how long it is, or turn it off, under Settings, as Pause after choosing.',
      ),
      text(
        'When the screen changes under a pointer that is holding still, whatever lands under it does not answer until you move the pointer a little. Nothing is chosen that you were not aiming at.',
      ),
      text(
        'A box that opens over the screen — Add category, Add emergency phrase, or a question such as Delete? — answers nothing until you move the pointer to it. Pressing outside it does not close it: use Cancel, or Escape.',
      ),
    ],
  },
  {
    title: 'Building a message',
    blocks: [
      text(
        'The box at the top holds the message you are putting together. A message of several phrases is built in edit mode, with :auto-speak: off.',
      ),
      text(
        "Your phone's or browser's own keyboard comes up only when you tap, click or rest in the box, and goes away when you choose anything else.",
      ),
      list(
        'In edit mode, rest on a phrase to put it in the box where the caret is, as it was written: the same words, marks and full stop you see when you edit it. Into an empty box, it opens to be reworded instead.',
        ':speak: after :save: says what is in the box and saves it as a phrase, in one rest. If Library has those words already, it only says them. The words stay in the box afterwards, to say again or go on from; :clear: starts something new.',
        'Type in the box to find phrases in Library. After you choose a phrase, what you type next starts a new search.',
        'In edit mode, a phrase you find by typing into an otherwise empty box opens to be changed when it is on the tab showing, and the board scrolls to its button.',
        'Phrases that begin with what you typed come first, then phrases with a word that begins with it. Last are phrases whose first letters it spells, so "ttyl" finds "Talk to you later".',
        'In each of those groups, the phrase you used most recently comes first.',
        'Use the tabs above the grid to show one category at a time. Every phrase is in Library, each one once. The categories you make hold phrases from Library, in an order of their own, and a phrase can be in as many as you like.',
        'The tabs always start with Translations, then Answers when there are some, then Library. Your own categories follow, in the order you arranged them.',
        'The tabs keep to one row, each name cut to its first seven letters except the tab showing. Any that do not fit, and any you hide, are behind :customize:, the last tab, which is there whenever a tab is off the bar.',
        'While the bar has no room for some tabs, :customize: is gold.',
        'Rest on :customize: for a grid of every tab; those the bar has no room for say No room. Rest on one to go to it, on :hide: or :show: to take it off the bar or put it back, and on :grip: to pick one of your own categories up and put it somewhere else. Nothing changes until Done.',
        'The two arrows floating over the last column of the grid scroll it: :up: and :down: move it most of a screen at a time, so the row at the top is always whole, and keep going while you rest on them — or click one and stay on it. Each is only there when there is further to go.',
      ),
      text('Rest on the words in the box to put the caret there, and type or paste from that point.'),
      text(
        'The box grows as the message does, up to five lines. Past that, :up: and :down: appear inside its right edge to scroll it, as on the grid.',
      ),
      text(
        'When there is something in the box, :speak: appears right after the last word, filled in green, and moves along as you add more. Rest on it to say the message aloud.',
      ),
      text(
        'On a computer or tablet, the far left of the row along the top of the box has the two for the clipboard:',
      ),
      list(
        ':copy: puts the message on the clipboard to send somewhere else.',
        ":paste: brings in whatever was last copied, at the point the caret is sitting, in whichever box has it — the message or a phrase being written, or a link's text or address.",
      ),
      text(
        ':please:, after :auto-speak: in the middle of the row, puts ", please" on the end of everything Peri says while it is lit — in the language Peri is speaking, so "por favor" in Spanish.',
      ),
      text(
        'Please is only said: it is not added to the phrase, to what is kept, or to what is copied. On the emergency bar it is said only if Peri already has the word for that language, so nothing there ever waits.',
      ),
      text(
        ':present:, at the end of the row on a computer or tablet, opens a window that shows everything Peri says in large writing — see Presenting to a call or a room.',
      ),
      text(
        'If a paste says it was blocked, allow clipboard access for Peri in your browser settings. Firefox does not offer the clipboard to a web page at all — there, use Ctrl+V if you have a keyboard.',
      ),
      text(
        ':clear: at the left end of the line empties the box, and then turns into :undo: so the clearing can be taken back.',
      ),
      text(
        'The last phrase you chose stays marked on the board, so you can see which one it was and where it has moved to. The mark goes as soon as you choose anything else.',
      ),
    ],
  },
  {
    title: 'Putting the phrases in a different order',
    blocks: [
      text(
        'The button at the right end of the category tabs sets the order the phrases are shown in. It shows the one that is on:',
      ),
      list(
        ':own-order: Custom order is your own order for that category — the order the board came in, until you arrange it yourself.',
        ':alphabetical: A to Z puts them in alphabetical order by what each one says.',
        ':recent: Recently used puts whatever you said last at the front.',
        ':frequent: Most used puts whatever you say most often at the front.',
      ),
      text(
        'Every tab starts on Most used. Nothing is lost by that: a phrase you have never said keeps the place the board gave it, so a board you have only just opened looks exactly as it always did and sorts itself out as you talk.',
      ),
      text(
        'The two that go by use count every phrase you choose. The board takes the new order once what you chose has been said, when you go to another tab and come back, or when you choose an order — and while you look for a phrase without saying anything, it holds still.',
      ),
      text(
        'When saying something moves the board, nothing can be chosen until you move the pointer a little — about the width of a fingertip — so the phrase that lands under it is not said by a gaze that has not moved.',
      ),
      text('Phrases you have never used sit after the ones you have, in the order the board already had them.'),
      text(
        'Peri counts what you use on this device only. It is never included in a backup and never sent anywhere, because it is a record of what you actually said.',
      ),
      text(
        'Each tab keeps its own order, so you can have one category alphabetical and another by what you use most. Opening a tab brings back the order you left it in, and the button always shows which one that is.',
      ),
      text(
        'Library and every category can be put in an order of your own. Each keeps its own, so arranging one moves nothing in another.',
      ),
    ],
  },
  {
    title: 'Putting the phrases in your own order',
    blocks: [
      text(
        'You can also arrange a category by hand. Turn :auto-speak: off for edit mode, open the category you want, and choose the phrase to move. It comes into the message box, and its button on the board has :grip: at its right edge, as the tab showing does.',
      ),
      list(
        ':grip: picks the phrase up. It turns blue, and the screen says what you are holding.',
        'Rest on another phrase to drop the held one there.',
        'Rest on :grip: again to put it back where it was.',
        'With a mouse you can drag :grip: onto another phrase instead, if that is easier.',
      ),
      text(
        'Arranging a category switches it to Custom order and keeps what you built. Whatever order was on screen when you moved something becomes your starting point, so you can sort A to Z first and then move the few you want elsewhere.',
      ),
      text('Library and each category have their own arrangement.'),
      text(
        'A phrase you add later goes at the end rather than disturbing what you arranged. Rewording a phrase leaves it exactly where you put it.',
      ),
      text(
        ':grip: is not there while what you type is searching the phrases, or on Translations, which keeps the order things were said in. Choosing another phrase, or leaving edit mode, puts down whatever you were holding.',
      ),
    ],
  },
  {
    title: 'Phrases with a choice',
    blocks: [
      text('Some phrases have a word left open, shown underlined — for example "Please turn on/off the lights".'),
      text(
        'Choosing one puts it in the message box as you see it in edit mode, with its choices still in curly brackets. The words are picked when it is said: a short chooser opens, you pick the word you want, and the sentence is said with it.',
      ),
      list(
        'With auto-speak on, the chooser opens as soon as you choose the phrase.',
        'In edit mode, the phrase goes in where the caret is, and the chooser opens when you rest on :speak:. The box keeps the phrase, so the next :speak: asks again.',
      ),
      text(
        'A phrase showing ___ has a blank with nothing behind it yet. It is added as it stands, with the blank ready to type over.',
      ),
    ],
  },
  // The syntax, kept apart from the section above: that one is for the person
  // speaking, this one is for whoever writes the phrases. Somebody who never
  // opens the editor never needs it.
  {
    title: 'Writing a phrase with choices',
    blocks: [
      text(
        'When you write or reword a phrase in edit mode, you can leave a word open for later. Put the choices in curly brackets, each in quotes, separated by commas:',
      ),
      list("I want the {'red', 'blue'} one", "Please turn {'on', 'off'} the lights"),
      text(
        'The phrase then shows "red/blue" on the button, and choosing it asks which one you meant before putting the sentence in your message.',
      ),
      text(
        'Curly brackets with nothing in them — {} — leave a blank instead. The phrase goes into the message as it stands, with the space ready to type into.',
      ),
      text(
        'Peri also knows some lists of its own, such as {pronouns} and {bodyparts}. Those need no quotes, and you can change what is in them under Aliases.',
      ),
      text(
        'A phrase keeps what you wrote, not what it shows. Opening one to fix a typo will not flatten its choices.',
      ),
    ],
  },
  {
    title: 'Making a phrase stand out',
    blocks: [
      text(
        'A phrase can carry a little formatting, so a button can be read at a glance. It changes how the phrase looks and nothing else — the words are spoken and searched exactly as they read.',
      ),
      list(
        '**two stars** for bold, *one star* for italic',
        '~~two tildes~~ for a line through',
        '`backticks` for a typed look',
        '# at the start of a line for a heading',
        '- at the start of a line for a bullet',
        '_underscores_ work for italic too, but only between words, so a_name_like_this is left alone',
      ),
      text(
        'A star on its own stays a star, so "2 * 3" is safe to write. Nothing becomes formatting until it is closed.',
      ),
      text(
        'Formatting is kept when you copy a message, and dropped when it is spoken or searched. Typing "help" still finds a phrase written as **Help** me.',
      ),
    ],
  },
  {
    title: 'Changing the phrases',
    blocks: [
      text(
        'Turn :auto-speak: off, in the middle of the message box, and edit mode is on. The two ask opposite things of a dwell on a phrase, so one of them is always on.',
      ),
      text(
        'In edit mode the message box is where phrases are written. Whatever is in it comes with you, so a message worth keeping becomes a phrase without being typed again.',
      ),
      text(
        'Turning edit mode on changes nothing you can see: the box keeps its words and the phrases stay as they were. Typing searches the phrases, so you can find the one to change by writing it. :clear: on the left starts a new phrase.',
      ),
      text('The controls on the box mean something else while it is on, in the same places:'),
      list(
        ':save:, right after the last word, saves what is in the box — where :speak: is the rest of the time, because it is what this mode is for. Like Speak, it is there once there is something to save.',
        ':speak: after :save: says what is in the box and saves it too, so a message you build is kept as a phrase. The words stay in the box once said; :save: on its own starts a new phrase.',
        'The phrase in the box has :delete: at the left edge of its button on the board, and :grip: at the right edge where it can be moved. :delete: asks first.',
        'While it asks, nothing else answers. Move the pointer well away before choosing Keep it or Delete: neither takes a rest or a click until you do. Enter deletes and Escape keeps it.',
        'While you change it, the phrase stays on the board, at the top if what you type is searching for others, so :delete: is always in reach.',
        ':delete: on Library deletes the phrase, from Library and from every category it is in. A phrase you added goes; one that came with the app is hidden.',
        ':delete: on one of your categories only takes the phrase out of that category. It is still in Library. Its question also offers Delete everywhere, under Take out, which deletes it as :delete: on Library would.',
        ':clear: at the left end of the line starts a new phrase — the same button that empties the message the rest of the time. :copy: and :paste: stay where they are; :copy: copies the phrase you are writing, and only :save: keeps it.',
        ':save: puts the phrase in the category whose tab is showing, or in Library alone when Library is showing. A phrase already in other categories stays in them too.',
        'If the words are already on the board, :save: puts that phrase in the category showing rather than making a second copy, and the line says so.',
        "The language and the voice in the row become this phrase's own: the voice it is said in, and the language that voice is for.",
      ),
      text('And on the board itself:'),
      list(
        'Choose any phrase into an empty box to bring it in and change its wording. While it is as you opened it, the phrases are dimmed and choosing one does nothing, so a rest while you read cannot add to it. The blue bar still works, and says what you choose on it rather than adding it to the phrase.',
        'Once you change its words, a phrase you choose goes in where the caret is. :clear: first to change a different phrase.',
        'A new phrase starts in the voice you last used, so adding several in a row takes one choice rather than one each.',
        'After a save, a delete, taking a phrase out of a category, deleting a category or adding an emergency phrase, :undo: at the top left puts the board back as it was, and :redo: makes the change again. Each names what it will do.',
        'Peri keeps your last 50 changes on this device, so they are still there after a reload. They are in no backup and go to no other device. On a phone there is no Undo or Redo, so a delete there is final.',
        'A category goes by itself once its last phrase is taken out, and an import leaves no empty ones behind. A new category you have not put anything in yet stays until you do.',
        'Use :add: right after the last button on the blue bar to add an emergency phrase, in either mode. Type its words and choose Save. It cannot say what a button already says.',
        'To change an emergency phrase, empty the box with :clear: and choose it. With words in the box, choosing one says it.',
        'An emergency phrase you choose has :delete: and :grip: on its button, the same way: :grip: picks it up to move it along the blue bar, and resting on another puts it there.',
      ),
      text('The category tabs work the same whether edit mode is on or not:'),
      list(
        ':add:, right after the last category tab, makes a new category.',
        'The tab that is showing has :hide:, which takes it off the bar and goes on to the next one. Every tab has it, Library and Translations too; :customize: puts them back.',
        'On a phone the tab showing keeps to its name: hiding and moving tabs are done in :customize:, which is always there.',
        'On a category you made, the tab that is showing has :grip: at its right edge as well, once there are five tabs or more on the bar.',
        'Rest on the name to change it: it turns into a box where it stands. Type the new name and press Enter, or just move on to another tab, to keep it. While the name is a box, :grip: becomes :delete:, the only button on the tab, which removes the category.',
        'It asks first, its phrases stay in Library, and :undo: brings it back.',
        ':grip: picks the tab up, and it turns blue. Rest on another tab to put it there, or on :grip: again to put it back.',
      ),
      text('Links behave a little differently from other text:'),
      list(
        'Paste or drag a web link into the message box or a phrase and it becomes the name of the page. The address is still there when you copy the message, but it is not read aloud.',
        'While the message box holds a link, two fields sit under the words: Text, what the link says, and Link, where it goes. Change either and the box changes with it. An address with no text is shown as it is.',
        'A phrase that is only a link opens it in a new tab instead of speaking. A phrase with words around a link is still spoken as usual.',
        'If a link does not open, allow pop-ups for Peri in your browser settings. Browsers only open new tabs off the back of a tap or a key press, and dwelling is neither.',
        "A link opens in the browser profile Peri is running in, signed in to whatever accounts that profile is. If several people share a computer, install Peri from each person's own browser profile, and their links will open with their own accounts.",
      ),
      text('Turn :auto-speak: back on to go back to speaking.'),
    ],
  },
  {
    title: 'Aliases',
    blocks: [
      text(
        'Open :menu: and choose :aliases: Aliases. Each one is a named list of words, and a phrase that writes that name in curly brackets offers the list to choose from.',
      ),
      text(
        'Peri comes with eleven — pronouns, directions, body parts, clothes, meals and so on — and two of them start empty: contacts, split into family, friends, caregivers and others, and your name. Fill those in and phrases such as "This is …" and "I\'m going to call …" come to life.',
      ),
      text(
        'With one word on a list it is filled in for you; with several, you are asked which one you mean. Take words off any list, or add your own.',
      ),
      text(
        'Three buttons sit above the lists: :add: adds one of your own, called new-list until you rename it; :edit: turns every heading into a name box with :remove: beside it to delete that list; :undo: puts back the last list you deleted.',
      ),
      text(
        'Any list can be renamed or deleted, including the ones Peri comes with. Doing that leaves a blank in the phrases that used it, since those were written with the old name in them.',
      ),
      text(
        'The lists all start closed, so what you arrive at is their names. Choose one to open it and it comes to the top of the panel; choosing another folds the first away again.',
      ),
      text('An open list shows its words as a grid, with four buttons above it:'),
      list(
        ':alphabetical: or :own-order: switches between A to Z and the order you put the words in.',
        ':arrange: moves them: choose a word to pick it up, then choose where it should go.',
        ':edit: turns every word into a box you can retype, with :remove: beside it to take that word off. Words can only be deleted there, so resting on one you are simply reading cannot lose it.',
        ':undo: puts back the last word you deleted, and again for the one before that.',
      ),
      text(
        'Every box here takes the caret from where you rest: hold still over the text and the caret lands under the pointer. Keep resting and the word under it is picked out; keep resting once more and the whole box is, ready to be typed over.',
      ),
    ],
  },
  {
    title: 'Settings',
    blocks: [
      text(
        'Open :menu: and choose :settings: Settings. :back: Back, in the top right corner, is the way out of any menu screen — and out of the menu itself.',
      ),
      text(
        'Settings and Aliases scroll if there is more than fits, with :up: and :down: floating at their right edge, as on the grid.',
      ),
      list(
        'Text size — how big everything is written, from half again as small to twice as large. It grows the words rather than the screen, so the board keeps the same number of phrases on it.',
        'Phrase dwell — how long to rest on a phrase before it is chosen. The blue bar takes this one too.',
        'Action dwell — how long to rest on buttons and menus.',
        'Auto-repeat — how quickly a button that keeps going, such as a scroll arrow, goes again while you go on resting on it.',
        'Pause after choosing — after a rest or a click is taken, others are ignored for this long, so resting where you last chose, or clicking twice, does not choose again. A second to begin with; Off turns it off.',
        'Volume and Speed — how the voice sounds.',
        'Peri’s keyboard — adds :keyboard: at the end of the modes, for a device you cannot otherwise type on, such as an iPad. Each device keeps its own answer.',
        'Getting started — this guide, one part at a time, each part you have been through marked :ticked:. It opens when you sign in until you say not to, here or with the box on its first page. Open it now brings it back whenever you like.',
        'Remote help — whether :remote-help: is in the menu. Off, it is not there and nothing is sent. See Getting help from somebody elsewhere.',
        'Spoken language — see Speaking another language.',
        'Presentation background — a picture to show behind the words in the presentation window. It is not in backups. With Synchronize on it goes to your other devices, locked with your passphrase like the board.',
        'Voice — :choose: opens a full screen of voices, with :up: and :down: at its right edge. Each one speaks as you choose it, so you can try several. Done keeps the last one; Cancel puts back the one you started with.',
        'Synchronize, ElevenLabs, Suggested answers and Your calendar and contacts — see Keeping two devices the same, Better voices and Getting suggested answers.',
        'Reset to Factory Defaults, at the very bottom, puts this board back to how Peri arrived — phrases, categories, lists, settings and any linked account. It offers to save a backup first, and you stay signed in.',
      ),
      text(
        'Every setting has a :reset: beside it that puts it back to how it came. It is quiet while the setting is already there.',
      ),
      text(
        'If phrases are being chosen by accident, make the dwell times longer. If waiting feels slow, make them shorter. There is no wrong setting — only what suits you.',
      ),
    ],
  },
  {
    title: 'Texting',
    blocks: [
      text(
        'Library includes what the common texting acronyms stand for — "Be right back", "Talk to you later", "In my opinion" and a couple of hundred more.',
      ),
      text(
        'They are written out in full rather than as BRB or TTYL, because everything here can be spoken aloud and letters cannot. Typing the acronym still finds most of them: type "ttyl" and the grid narrows to "Talk to you later".',
      ),
      text(
        'The rude ones are in there too, with the rude word cut down to its first letter — "What the f". If you would rather they were not on your board, turn :auto-speak: off for edit mode and delete the ones you do not want.',
      ),
    ],
  },
  {
    title: 'Saying something again',
    blocks: [
      text(
        'Every message you speak or copy is kept in Library as a phrase of its own, unless Library has it already — a phrase with its choices made counts as the phrase it came from. It counts as just used, so it comes first under Recently used and first among what typing finds.',
      ),
      list(
        'Type the start of it, or the start of any word in it, to find it again.',
        'Put Library in Recently used order to see what you said last, newest first.',
        'Something said twice is kept once.',
        'A message said for the first time is marked on the board once it has been said and you clear the box, and the board scrolls to it, wherever the order puts it.',
      ),
      text(
        'Said on a category of your own, it goes in that category too, as Save would file it — and so does a phrase already in Library, so one you found by typing on a tab and said is on that tab afterwards. Undo takes either back.',
      ),
      text(
        'Said on Library, it is in no category. In edit mode you can file it under others, like any phrase, or delete it. Deleting is worth knowing about if you have just said something private.',
      ),
      text(
        'Undo can bring back a phrase you deleted, so its words stay on this device among your last 50 changes until newer ones push them out.',
      ),
      text(
        'Because it is a phrase, it goes wherever your phrases go: into a backup file, to your other devices if Synchronize is on, and with the phrases on your board when you ask for suggested answers.',
      ),
    ],
  },
  {
    title: 'Better voices',
    blocks: [
      text(
        'The voices in the Voice list come from your device. They are instant, they cost nothing and they work with no internet.',
      ),
      text(
        'Which of them you see depends on your browser, not on Peri. Peri lists every voice the browser offers it:',
      ),
      list(
        'On a Mac, Chrome offers every voice installed in System Settings. Safari offers fewer, so use Chrome there for the full list.',
        'On an iPad or iPhone every browser offers the same shorter list, and Enhanced and Premium voices you downloaded are often missing from it. Restarting the device after downloading one sometimes helps.',
        'Siri voices and Personal Voice are never offered to a web page, on any device.',
        'Peri looks for new voices each time you open the Voice list and each time you come back to it, so one you have just downloaded shows up if the browser offers it.',
        'A voice chosen in one browser that another does not offer is said in the default voice there, never in silence.',
      ),
      text(
        'If you would rather not sound like a browser, you can link an ElevenLabs account under Settings. Paste the API key from your ElevenLabs account — :paste: beside the field puts it in — and its voices join the same list — the same voices in every browser and on every device.',
      ),
      list(
        'These voices need an internet connection, and take a moment to arrive the first time — including when you try one in the voice list.',
        'They use your own ElevenLabs credits. A phrase said again costs nothing — Peri keeps what it already fetched, and keeps it when you close the app.',
        'With Synchronize on, a phrase paid for on one device is not paid for again on another. The audio waits on the server, locked with your passphrase like everything else.',
        'If one cannot be fetched, Peri speaks with the device voice instead rather than saying nothing.',
        'The blue emergency bar always uses the device voice, so it stays instant and works offline.',
      ),
      text(
        'Choosing one of these voices means the words you speak are sent to ElevenLabs to be turned into audio. Unlink the account, or pick a device voice, and nothing is sent.',
      ),
      text(
        'Your key is never put in a backup file, so sharing a backup does not share your account. It does travel between your own devices if you have Synchronize on — locked with your passphrase like everything else — so the voices work on all of them without pasting the key again.',
      ),
      text(
        'The audio itself is never in a backup file either. It is kept on the device that fetched it, and with Synchronize on, on the server for your other devices. Stop and erase the copy takes all of it back.',
      ),
      text(
        'It is hidden once it is linked, with :show: to show it, :hide: to hide it again, and :copy: to copy it. ElevenLabs only shows a key at the moment you make it, so this is how you get the same one onto another device without going back to them for a new one.',
      ),
      text(
        'With a lot of voices to choose from, the row of buttons above the grid narrows it — by collection for your ElevenLabs voices, by language for the ones on this device.',
      ),
    ],
  },
  {
    title: 'Speaking another language',
    blocks: [
      text(
        'Set a spoken language under Settings and Peri translates what you say before it says it. Your board does not change — you go on reading your own phrases in your own words — and what comes out of the speaker is the other language, for somebody listening who does not share yours.',
      ),
      list(
        'The phrases Peri comes with are translated already. They are instant, they work with no internet, and nothing about them is sent anywhere.',
        'Phrases you wrote yourself, phrases with a blank filled in, and messages you build out of several are not. Those are translated as you go, by Peri, using its own account — there is nothing to set up and nothing to pay for.',
        'Anything translated once is kept on the device, so the second time is instant and costs nothing.',
        'The blue emergency bar never waits for a translation. A phrase it already has, it says in your chosen language; one it does not, it says in the words you wrote — instantly, either way.',
      ),
      text(
        'The phrases you wrote yourself are sent to Google to be translated, once each, and the answer is kept on your device so they are not sent again. The phrases Peri ships are never sent anywhere, because they are translated before the app is built. Setting the language back to your device default stops all of it.',
      ),
      text(
        'Peri also picks a voice for the language, so what is said sounds like the language it is in rather than your own voice reading a foreign sentence. Choosing a particular voice yourself overrides that.',
      ),
      text(
        'There is nothing to link and no key to keep safe. Translating is part of the app, unlike a better voice, which is an account of your own — so if you ever see a phrase come out in English when it should not have, it is a phrase Peri could not reach the service for, not something you forgot to set up.',
      ),
    ],
  },
  {
    title: 'Hearing a question',
    blocks: [
      text(
        ":listen:, first of the modes in the middle of the message box's row, turns on the microphone. What it hears is typed where the caret is, as if you had typed it — so a question somebody asks you lands in the message box, where you can correct it and ask for answers to it.",
      ),
      list(
        'Rest on :listen: to turn it on, and again to turn it off. It is lit while it is on, and brighter while sound is coming in.',
        'It stays on until you turn it off, carrying on after a pause. It goes deaf while Peri is speaking, so your own words are not typed back in, and listens again when Peri stops.',
        "The words go in at the caret, in whichever box has it — the message, a phrase being written, or a field such as a link's text. Move the caret and the next words go there.",
        'The words change as they arrive, the browser guessing and then settling, so you can see it is working.',
        'Recognisers mis-hear names. Rest on the box to put the caret in, and rest longer to select a word or the lot, as you would to correct anything you typed.',
        'Nothing about the board changes when it is on: :auto-speak:, :please: and what is in the box stay as they were.',
      ),
      text(
        'Your browser does the listening, not Peri. Most browsers send what the microphone picks up to a speech service of their own to turn it into words — the same one behind dictation elsewhere on your device. That is between you and your browser, and it does not pass through us.',
      ),
      text(
        'The first time you use it your browser asks your permission. If you refuse, a line says so, the microphone turns off, and nothing else about the board changes.',
      ),
      text(
        'Nothing heard is kept apart from what you leave in the box, which is the same as anything you typed there.',
      ),
    ],
  },
  {
    title: 'Getting suggested answers',
    blocks: [
      text(
        'With an Anthropic account set up under Settings, :suggest: comes after :speak: once there are words in the message box. Rest on it, and Peri offers answers to what the box says — up to twenty of them, on the board, under a tab called Answers.',
      ),
      text(
        'Put the key in with :paste: beside the field, then Save. Saving the key sends it to Anthropic once, on its own, to check that it works, so a key with a typo in it is caught there rather than when somebody is waiting for an answer.',
      ),
      text(
        'If an answer takes more than about three seconds, Peri says a short apology out loud — the sort of thing you would say yourself while you thought — so that whoever asked is not left in silence.',
      ),
      text(
        'It is never the same one twice in an hour, and it is not kept as something you said: it does not go into Library, and it is not part of the conversation the next answer is written against.',
      ),
      text(
        'It asks only when you rest on :suggest: — nothing is sent because words arrived. The board goes to the answers as they come, and back to where you were if none came.',
      ),
      list(
        'They are only ever suggestions. Resting on one puts it in the message box in place of the question, and resting on another swaps it. It is never spoken for you: you say it by resting on :speak:.',
        'You can change every word of it first, rest on another answer to swap it, or :clear: it and say something else entirely.',
        'They stay until the next question is answered. Emptying the box, changing it, listening again or even closing Peri leaves them under the Answers tab, in case you want to go back to one.',
        'While new ones are on their way the old ones are out of sight, so they cannot be mistaken for answers to the new question. If asking fails, they come back.',
        'While it is thinking, the Answers tab says so. They usually take a second or two, longer if it has to look something up.',
        'The answers come from three places: your own phrases, answers it writes itself, and anything it had to look up. Your phrases are up to a third of them, word for word, with any gap left open — the rest are words your board has not got, which is usually what you are short of when somebody asks you something.',
        'It answers questions about the world as somebody who knows the subject would — the medicine, the law, the car, the football — rather than vaguely, and looks something up if it has to.',
        'It does not answer questions about you: it has never met you, so anything about what you did, felt or want comes back as a gap for you to fill in, with the caret landing in it when you choose that answer.',
      ),
      text(
        'What is in the message box is sent to Anthropic to be answered, on your own account and your own credits, and the phrases on your board go with it — the ones Peri comes with, any you wrote yourself, and the messages you have said, which are kept as phrases. How often you use each one does not.',
      ),
      text('Nothing is sent by listening, or by typing — it goes only when you rest on :suggest:.'),
      text(
        'Where the answer needs looking up, it is searched for on the web, so the question reaches a search index too. That takes a few seconds, which is why it only happens when the question really needs it.',
      ),
      text(
        'Your key is never in a backup file, and with Synchronize on it travels encrypted to your own devices like the ElevenLabs one.',
      ),
      text(
        'Questions from the last day are kept on this device with the answer you chose, and sent with the next question, so a conversation carries on making sense — asked "tea or coffee" and then "milk?", it knows what the second one is about.',
      ),
      text(
        'The last answers offered are kept too, so they are still under the Answers tab if Peri is closed and opened again — but only the ones you took are ever sent anywhere.',
      ),
      text('All of it is forgotten after a day, and the same Settings row has a button to forget it now.'),
      text(
        'That row also lets you choose which model writes the answers. Quickest is the default, because somebody is waiting in front of you. Two of the others read a question more closely and take a little longer, and the last one writes more like a person and less like a form.',
      ),
      text('Without a key :suggest: is not there and nothing is sent, and the microphone works exactly the same.'),
      text(
        "Signed in with Google, the answers can use your calendar and your contacts. Google's screen asks when you sign in, and you can untick either there.",
      ),
      list(
        'The calendar is only looked at when a question is about your plans — "when is the dentist?", "what are you doing on Saturday?" — and only for the days and words that question needs.',
        "Contacts are only looked up when a question needs somebody's number, email or birthday, or somebody to invite, and only by the name it needs.",
        "What is found goes to Anthropic with the question: each event's title, time and place, and each person's name, email, phone and birthday — never an event's description or a contact's notes.",
        'The calendar is read as what you planned, not what happened: an answer can say you have the dentist at ten, never that you went or how it was.',
        'An answer can carry an appointment to add, move or cancel, inviting your contacts, written under its words. It is made only when you choose that answer and say it, and a line says when it is done.',
        'Change the words of that answer before you say it and nothing is added, moved or cancelled.',
        'Aliases has a button to add the names in your Google contacts to the contacts list.',
        'Remote help can find someone in your Google contacts by name, to send its invitation to.',
        'Each device you sign in on has its own access, never in a backup file and never sent to your other devices.',
        'Settings → Your calendar and contacts says whether it is connected. Disconnect takes the access back at Google as well; signing in with Google again gives it back.',
      ),
    ],
  },
  {
    title: 'Finding what you have said in another language',
    blocks: [
      text(
        'Everything you say in another language is kept under a Translations tab, the first in the row of tabs. Each button shows the words that came out, with your own wording underneath it, so you can still read the tab even though the phrases on it are not in your language.',
      ),
      list(
        'Newest first, always. The tab is a record of what you said rather than a category, so it is not one you can reorder or arrange by hand.',
        'Choosing one says it again, in that language and in the voice you chose for it. It is not translated a second time.',
        'A phrase said in two languages is on the tab twice, once for each.',
        'In edit mode, :delete: on a translation you choose forgets it, and Save keeps it as a phrase of your own. A kept one is an ordinary phrase, spoken in whatever language the board is set to.',
      ),
      text(
        'It stays on this device. It is a record of what you actually said, so it is never in a backup file and never sent to your other devices — the same as how often you use each phrase. A factory reset clears it.',
      ),
    ],
  },
  {
    title: 'A different voice for one phrase',
    blocks: [
      text(
        "In edit mode the language and the voice in the message box's row are the phrase's own rather than the board's: the voice it is said in, and the language that voice is for. Outside edit mode the same two are the board's, which is why there is only one pair to learn.",
      ),
      text(
        'The voice one opens the same full screen of voices as Settings does, and each one you try says the phrase itself rather than a sample — so you hear how that sentence sounds in it.',
      ),
      text(
        'Leave it as "Same as everything else" for almost everything. Set it where a phrase wants a voice of its own: someone you are quoting, a name said the way its owner says it, something that has to cut through a noisy room.',
      ),
      text(
        'Peri fetches that phrase the moment you choose the voice and keeps it, so saying it later is instant. That is also why an emergency phrase can have its own voice: it is already here, with nothing to wait for. If it ever is not, the emergency bar speaks with the device voice straight away rather than pausing.',
      ),
    ],
  },
  // On its own rather than inside Building a message, where it began as a
  // paragraph and grew a camera, a microphone and a picture.
  {
    title: 'Presenting to a call or a room',
    blocks: [
      text(
        ':present:, at the end of the row along the top of the message box, opens a presentation window: everything Peri says appears there in large writing. It is on a computer or tablet, not a phone.',
      ),
      text(
        'Share that one window in a video call, or put it on a second screen turned towards the room, and people can read along while the board stays yours.',
      ),
      list(
        'The words run across the bottom third of the window, as captions do. The newest is at the foot, and the rest scrolls up as more is said.',
        'Make the window as large as you like. The writing grows with it.',
        'Rest on :present: again, or close the window, to stop. Closing Peri closes it too.',
      ),
      text('In the corner of the window are two buttons. Each works on its own, so use either, both or neither.'),
      list(
        ':camera: shows your camera behind the words, as large as the window allows without stretching it. The background picture steps aside while it is on.',
        ':mic: mixes in your microphone: what it hears plays from the window beside Peri’s voice, so a call sharing the window hears the room too. Echo cancellation is on, but headphones are best.',
      ),
      text('The sound:'),
      list(
        'An ElevenLabs voice plays in the presentation window, so sharing the window shares the sound. If your call app offers to share sound with a window, turn that on.',
        'A device voice always plays from Peri itself — browsers give it no other way out. A call hears it if your call app shares your computer’s sound, or through your microphone.',
        'If the window says the sound is playing from Peri, select the window once. Browsers only play sound in a window somebody has pressed in, and the microphone waits for the same.',
      ),
      text(
        'A picture behind the words can be chosen under Settings, as Presentation background. It is not in backups; with Synchronize on, your other devices show it too.',
      ),
      list(
        'If the window does not open, allow pop-ups for Peri in your browser settings, as for links.',
        'If the camera or microphone does not start, allow Peri to use it in your browser settings.',
        'Nothing in the window is recorded, kept or sent by Peri. The camera and microphone stay on this device unless you share the window yourself.',
      ),
    ],
  },
  {
    title: 'Showing Peri on a TV',
    blocks: [
      text(
        ':cast:, in the menu, says how to show the whole of Peri’s screen on a TV from the device you are using, with that device’s steps first.',
      ),
      list(
        'An iPad, iPhone or Mac uses Screen Mirroring, to an Apple TV or a TV that takes AirPlay.',
        'Chrome and Edge can cast the tab or the screen to a Chromecast or a Google TV, from any computer.',
        'Windows, Android and a Chromebook cast from Quick Settings.',
        'Peri cannot start it for you: a web page is not allowed to. The TV shows everything on the screen, the words you write before you say them too.',
        'To show only what is said, use :present: instead — see Presenting to a call or a room.',
      ),
    ],
  },
  {
    title: 'Getting help from somebody elsewhere',
    blocks: [
      text(
        ':remote-help:, in the menu, invites somebody to help from wherever they are: a family member, a therapist, whoever set Peri up. You can hear and see each other, they can see your screen once you share it, and they can work Peri for you once you let them.',
      ),
      list(
        'Under Send it to, choose Email or Text beside a helper. Peri makes the invitation — a short hello asking them to help, and the link — and opens Mail or Messages with it written and addressed. Send it from there. The link works once, for ten minutes.',
        'Add a helper saves a name with an email address or a mobile number, on this device only — never in a backup or sent to your other devices. Signed in with Google, you can find someone in your contacts instead.',
        'Or choose Invite a helper, then Copy the invitation, and paste it into a message yourself.',
        'They open it on a computer, type their name and join. Peri asks whether to let them in, by the name they typed. Let them in only if you invited them.',
        'Along the top, :mic: and :camera: turn yours on and off, and :share-screen: shares your screen. They see nothing of yours until you turn something on.',
        'Sharing the screen needs a click or a tap: the browser will not start it from a rest. Choose Peri’s own tab in the list it shows, so their clicks can reach Peri.',
        'On an Android phone or tablet, or in a browser that cannot share its screen, there is no :share-screen:, and so no :control: either: the two of you hear and see each other.',
        'They can ask for :control:. Give it, and they can do anything in Peri that you can, speaking included. The bar turns gold while they have it, and Take control back is always on it.',
        ':end-session: ends it at once, from either side.',
      ),
      text(
        'Peri’s site only introduces the two of you: your name, a one-time link and their name, deleted once you let them in or within a quarter of an hour. Sound, video, your screen and control go straight between you, encrypted. Where a network will not allow that, they pass through a relay that cannot read them.',
      ),
      text(
        'On an iPad or an iPhone, no web page can share the screen, so remote help there is a FaceTime call instead, and :remote-help: says how: share your screen from the call’s More menu, and they can ask to work it. Peri sends nothing for it.',
      ),
    ],
  },
  {
    title: 'Keeping two devices the same',
    blocks: [
      text(
        'A tablet by the bed and a phone in a wheelchair can hold the same board. Sign in with the same account on both, open Settings, and press Start on the Synchronize row. Anything you change on one appears on the other within a minute or so.',
      ),
      text(
        'Signing in opens that account’s own board, not the guest’s. If you have been using Peri as a guest, save a backup under Backup and sharing first, and bring it in once you have signed in.',
      ),
      text(
        'It asks for a passphrase, and this is not a password to an account. It is the key your board is locked with before it leaves the device, and it is what the other device needs to unlock it. Choose the same one on every device, and write it down somewhere safe. :paste: beside the field puts in one you have copied.',
      ),
      text(
        'The passphrase stays in that row, hidden, with :show: and :copy: beside it — so the device you set up first can give it to the next one. Copying does not put it on the screen, which matters in a room with other people in it.',
      ),
      list(
        'The Code under the setting is six characters worked out from your passphrase. Two devices showing the same code agree; two showing different codes have different passphrases, and will never see each other.',
        'A passphrase typed differently is not an error message. It is simply a different board, so nothing arrives and nothing is lost.',
        'Nobody can reset it for you. We cannot read your board and cannot help you open it.',
      ),
      text(
        'The first device to turn it on publishes what it has. When a second device joins and already has phrases of its own, it asks which board to keep — nothing is replaced until you answer.',
      ),
      text(
        'After that, the last change wins. Edit on two devices without letting them meet in between and the earlier edit is the one that goes, so it is worth letting each device settle before picking up the other.',
      ),
      text(
        "Text size, volume and Peri's keyboard are left alone. They belong to the device in front of you — a phone at arm's length and a tablet on a mount want different numbers — so each keeps its own. Everything else follows you: dwell times, the voice, your phrases and lists.",
      ),
      text(
        'The tabs you have hidden, the order each tab shows its phrases in, and the changes Undo can reach stay on each device too: they are how you work on that one.',
      ),
      text(
        'If you have linked an ElevenLabs account, the audio it makes waits on the server too, so the second device does not spend your credits saying what the first already said. It is kept clip by clip, apart from the board, and locked the same way.',
      ),
      text(
        'So does the picture behind the presentation window, if you chose one: it goes up once, apart from the board and locked the same way, and the other devices show it as soon as they have fetched it.',
      ),
      text(
        'Synchronize is not a backup. It keeps devices alike, which means a phrase deleted on one is deleted on the others — that is the point of it, and it is also why a saved backup file is still worth having.',
      ),
      text(
        'Stop, and this device stops sending and receiving while the copy stays where it is for the other devices. Stop and erase the copy, beside it, removes it from the server as well — the board, every clip of audio and the picture with it. Your passphrase stays either way, so starting again does not mean typing it again.',
      ),
    ],
  },
  {
    title: 'Backup and sharing',
    blocks: [
      text(
        'Open :menu: and choose :backup: Backup & sharing. Everything you have changed can be saved as one file: the phrases you added, the wording you changed, your categories and their order, what you removed, your word lists and your settings.',
      ),
      list(
        'Save a file keeps a copy in your downloads. Copy puts the same thing on the clipboard.',
        'What to save, with :choose: beside it, opens a full screen of categories. Everything is the default; tick as many single categories as you like instead — useful for passing a set of phrases to someone else.',
        'Choose a file, or Paste a backup, to bring one in.',
      ),
      text(
        'Bringing a backup in offers two ways to do it. Add to what’s here keeps everything already on this device and never removes a phrase. Replace everything makes this device match the file exactly, including anything the file had removed.',
      ),
      text('The phrases Peri came with are already in the app, so they are not in the file. It stays small.'),
    ],
  },
  {
    title: 'Your phrases in a spreadsheet',
    blocks: [
      text(
        'Backup & sharing can also give you every phrase on the board as a spreadsheet, one to a row, with your word lists from Aliases after them — to read, print, or change in Excel or Google Sheets, then bring back. Writing a lot of phrases is much quicker there, for whoever helps you set the board up.',
      ),
      list(
        'Save for Excel makes a workbook. It is the one to edit in Excel, because every cell in it stays as the words you wrote.',
        'Save as CSV makes a file almost anything can open. Excel can turn a phrase like 1/2 into a date when it opens one, so use the Excel file there.',
        'Copy for Sheets copies the whole board. In Google Sheets, open an empty sheet, put the cursor in the first cell, and paste.',
      ),
      text(
        'Each row has three columns: Categories, Phrase and ID. Categories lists the categories a phrase is in, with a semicolon between each; leave it empty for Library alone. Change the first two as much as you like. Leave the ID alone — it is how Peri knows which phrase a row is.',
      ),
      text('A row with no ID is a new phrase.'),
      text(
        'A phrase can keep its choices and its formatting in the sheet, written the way you would write them in Peri: {pronouns}, **bold**.',
      ),
      text(
        'The word lists come after the phrases, one word to a row, with the name of the list in curly brackets as the category — {contacts} — and no ID. Add a row like that to put a word on a list, or to start a new list. A list with nothing on it is a single row with the phrase left empty.',
      ),
      text(
        'To bring it back, Choose a spreadsheet takes an Excel file or a CSV. From Google Sheets, select every cell including the top row, copy, and rest on Paste from Sheets. You can also use File, Download, Microsoft Excel in Sheets and choose that file.',
      ),
      text(
        'Peri says what the sheet will change before it changes anything. Add and update puts in the new phrases, the changed ones and the new words on each list, and never takes anything away.',
      ),
      text(
        'Replace phrases and lists makes the board match the sheet, so a row you deleted is a phrase, or a word on a list, deleted from the board — and a list with no rows left is taken away. It says how many that is first, and it is only offered for a sheet with an ID column.',
      ),
      text(
        'A sheet with no word lists in it leaves your lists as they are, and the button says Replace all phrases instead.',
      ),
      text(
        'Nothing is sent anywhere. The file goes where your browser saves files, and a copy stays on the clipboard.',
      ),
    ],
  },
  {
    title: 'Keyboard and switch access',
    blocks: [
      text(
        'Every button can be reached with the Tab key and activated with Enter or the space bar, so the app can be used with a keyboard or a switch instead of a pointer.',
      ),
      text('The button currently in focus is outlined, so you can always see where you are.'),
      text(
        'In the message box, Enter does what :speak: does, or :save: in edit mode, and Escape empties the box as :clear: does. Enter with Shift, Ctrl, Alt or Command held starts a new line.',
      ),
    ],
  },
  {
    title: 'A smaller keyboard on a phone or tablet',
    blocks: [
      text(
        'Your phone or tablet keyboard comes up only when you tap, click or rest in the message box, and goes away when you choose anything else. When it is up, these settings make it take less of the screen.',
      ),
      text('On an iPhone:'),
      list(
        'Touch and hold the globe or emoji key, then choose the keyboard pushed to the left or right. It is narrower, and leaves the rest of the row free.',
        'Settings, General, Keyboard: turn off Predictive Text, which takes away the row of suggested words above the keys.',
      ),
      text('On an iPad:'),
      list(
        'Pinch the keyboard in with two fingers to make it a small floating one you can drag anywhere. Pinch it out again to put it back.',
        'Or touch and hold the keyboard key in the bottom corner, and choose Floating.',
        'Settings, General, Keyboard: turn off Predictive Text and Shortcuts, which take away the row above the keys.',
      ),
      text('On Android, with Gboard:'),
      list(
        'Gboard settings, Preferences, Keyboard height: choose Short or Extra short.',
        'Open the menu in the row above the keys and choose Floating for a small keyboard you can drag, or One-handed for a narrower one.',
      ),
      text('On Android, with Samsung Keyboard:'),
      list(
        'Samsung Keyboard settings, Size and transparency: drag the edges in to make it smaller.',
        'The row above the keys has Floating and One-handed modes as well.',
      ),
      text(
        'A Bluetooth keyboard paired with the device takes the onscreen keyboard away altogether. Or turn on Peri’s keyboard in Settings and use :keyboard: instead, which Peri draws itself.',
      ),
    ],
  },
  {
    title: 'Using it offline',
    blocks: [
      text(
        'Peri can be installed, so it opens like any other app and keeps working with no internet connection. Install it while you have a connection, then open it once from its new icon and leave it a few seconds: that is when it is stored on the device.',
      ),
      text('On an iPad or iPhone:'),
      list(
        'Open Peri in Safari, tap the Share button — the square with an arrow pointing up — and choose Add to Home Screen. You may have to scroll the list to find it. Tap Add.',
        'On iPadOS or iOS 16.4 or later, Chrome and the other browsers have Add to Home Screen in their Share menu too.',
        'The app on the home screen keeps its own board, apart from Safari. Before you start using it, save a backup in Safari under Backup & sharing and choose that file in the app, or turn on Synchronize in both.',
      ),
      text('In Chrome on a Mac or a PC:'),
      list(
        'Choose the install button at the right end of the address bar, a screen with an arrow, or open the ⋮ menu and choose Cast, save and share, then Install page as app.',
        'It opens in a window of its own and appears with your other apps. It shares its board with Peri in Chrome on that computer, so nothing needs moving across.',
      ),
      text('On a Chromebook:'),
      list(
        'In Chrome, choose the install button at the right end of the address bar, or open the ⋮ menu and choose Cast, save and share, then Install page as app.',
        'Peri then appears in the launcher. Right-click its icon on the shelf and choose Pin to keep it there. It shares its board with Peri in Chrome.',
      ),
      text('On an Android phone or tablet:'),
      list(
        'In Chrome, open the ⋮ menu and choose Add to Home screen, then Install.',
        'It shares its board with Peri in Chrome on that device.',
      ),
      text(
        'It updates itself each time it is opened with a connection. If a new version comes out while Peri is open, a strip at the top says so: Update now reloads Peri into it, and Later waits. Updating empties the message box, so finish what you are saying first.',
      ),
      text(
        'Your phrases, your word lists and your settings are stored on this device. Nothing is uploaded unless you switch on one of the few things listed below, and signing in does not change that.',
      ),
      text(
        'Each account signed in on a device keeps a board of its own there, and nobody signed in with a different account can open it. Signing out leaves yours where it is, for when you sign back in. Everyone who continues as a guest shares one guest board.',
      ),
      text('A few things use the internet, and each is yours to switch on:'),
      list(
        'Synchronize keeps an encrypted copy of your board on our server, for your other devices. We cannot read it.',
        'An ElevenLabs voice sends the words you speak to ElevenLabs to be spoken back.',
        'A spoken language sends the phrases you wrote yourself to Google to be translated, once each.',
        'Listening lets your browser send what it hears to a speech service of its own, and :suggest: sends what is in the message box, with your phrases, to Anthropic.',
      ),
      text(
        'With no connection each of those simply stops. Everything else carries on, the emergency bar included.',
      ),
      text(
        'Because your board is kept in the browser, clearing your browser data would take it with it. Save a backup from time to time — see Backup and sharing above.',
      ),
    ],
  },
]
