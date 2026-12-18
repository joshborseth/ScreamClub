import { Array, Effect, Match, Option, Schema, Stream } from 'effect'
import { HttpApiClient } from 'effect/http-api'
import { Command, Dom, Http, Runtime, Subscription, type Update } from 'foldkit'
import type { Document, Html, HtmlBuilder } from 'foldkit/html'
import { defineMessageUnion } from 'foldkit/message'
import { defineTaggedUnion } from 'foldkit/schema'
import { modifyFields } from 'foldkit/struct'

import { Api } from '@scream-club/api'
import { Sheet } from '@scream-club/api/signups/sheet'

import {
  CHAIN_IMAGE,
  HOLD_STAR_IMAGE,
  MOUTH_LOWER_IMAGE,
  MOUTH_THROAT_IMAGE,
  MOUTH_UPPER_IMAGE,
  RING_IMAGE,
  STAR_PATHS,
  TREELINE_IMAGE,
  starImage,
  swatchImages,
} from './art'

const API_URL = import.meta.env.VITE_API_URL

const MIN_ROWS = 7
const SPARE_ROWS = 2
const MAX_NAME_CHARS = 80
const MAX_EMAIL_CHARS = 254

const DONE_TITLE_ID = 'done-title'
const NAME_INPUT_ID = 'signup-name'

const CONNECTION_ERROR =
  "Couldn't reach the sheet. Check your connection and try again."
const GENERIC_ERROR = 'Something went wrong. Please try again.'

// MODEL

export const SheetState = defineTaggedUnion({
  Loading: {},
  Loaded: { sheet: Sheet },
  Failed: { maybeSheet: Schema.Option(Sheet) },
})
export type SheetState = typeof SheetState.Type

export const Submission = defineTaggedUnion({
  Editing: {},
  Submitting: {},
  Rejected: { message: Schema.String },
  Done: {},
})
export type Submission = typeof Submission.Type

export const Model = Schema.Struct({
  name: Schema.String,
  email: Schema.String,
  website: Schema.String,
  sheet: SheetState,
  submission: Submission,
  screaming: Schema.Boolean,
})
export type Model = typeof Model.Type

// MESSAGE

export const Message = defineMessageUnion({
  UpdatedName: { value: Schema.String },
  UpdatedEmail: { value: Schema.String },
  UpdatedWebsite: { value: Schema.String },
  SubmittedForm: {},
  ClickedAddSomeoneElse: {},
  SucceededFetchSheet: { sheet: Sheet },
  FailedFetchSheet: {},
  SucceededSubmitSignup: {},
  FailedSubmitSignup: { message: Schema.String },
  CompletedFocusDoneTitle: {},
  CompletedFocusNameInput: {},
  PressedScream: {},
  ReleasedScream: {},
  BlockedScreamMenu: {},
})
export type Message = typeof Message.Type

// COMMAND

const makeClient = HttpApiClient.make(Api, { baseUrl: API_URL })

export const FetchSheet = Command.define('FetchSheet', {
  messages: [Message.SucceededFetchSheet, Message.FailedFetchSheet],
  execute: makeClient.pipe(
    Effect.flatMap(client => client.Signups.getSheet()),
    Effect.map(sheet => Message.SucceededFetchSheet({ sheet })),
    Effect.catch(() => Effect.succeed(Message.FailedFetchSheet())),
    Effect.provide(Http.layer),
  ),
})

export const SubmitSignup = Command.define('SubmitSignup', {
  args: {
    name: Schema.String,
    email: Schema.String,
    website: Schema.String,
  },
  messages: [Message.SucceededSubmitSignup, Message.FailedSubmitSignup],
  execute: payload =>
    makeClient.pipe(
      Effect.flatMap(client => client.Signups.signUp({ payload })),
      Effect.as(Message.SucceededSubmitSignup()),
      Effect.catch(error =>
        Effect.succeed(
          Message.FailedSubmitSignup({
            message: Match.value(error).pipe(
              Match.withReturnType<string>(),
              Match.tag('InvalidSignup', 'RateLimited', ({ message }) => message),
              Match.tag('HttpClientError', ({ reason }) =>
                reason._tag === 'TransportError'
                  ? CONNECTION_ERROR
                  : GENERIC_ERROR,
              ),
              Match.orElse(() => GENERIC_ERROR),
            ),
          }),
        ),
      ),
      Effect.provide(Http.layer),
    ),
})

export const FocusDoneTitle = Command.define('FocusDoneTitle', {
  messages: [Message.CompletedFocusDoneTitle],
  execute: Dom.focus(`#${DONE_TITLE_ID}`).pipe(
    Effect.ignore,
    Effect.as(Message.CompletedFocusDoneTitle()),
  ),
})

export const FocusNameInput = Command.define('FocusNameInput', {
  messages: [Message.CompletedFocusNameInput],
  execute: Dom.focus(`#${NAME_INPUT_ID}`).pipe(
    Effect.ignore,
    Effect.as(Message.CompletedFocusNameInput()),
  ),
})

// UPDATE

export const update = (model: Model, message: Message) =>
  Message.match<Update.Return<Model, Message>>(message, {
    UpdatedName: ({ value }) => ({
      model: modifyFields(model, { name: () => value }),
    }),

    UpdatedEmail: ({ value }) => ({
      model: modifyFields(model, { email: () => value }),
    }),

    UpdatedWebsite: ({ value }) => ({
      model: modifyFields(model, { website: () => value }),
    }),

    SubmittedForm: () =>
      model.submission._tag === 'Submitting'
        ? { model }
        : {
            model: modifyFields(model, {
              submission: () => Submission.Submitting(),
            }),
            commands: [
              SubmitSignup({
                name: model.name,
                email: model.email,
                website: model.website,
              }),
            ],
          },

    ClickedAddSomeoneElse: () => ({
      model: modifyFields(model, { submission: () => Submission.Editing() }),
      commands: [FocusNameInput()],
    }),

    SucceededFetchSheet: ({ sheet }) => ({
      model: modifyFields(model, { sheet: () => SheetState.Loaded({ sheet }) }),
    }),

    FailedFetchSheet: () => ({
      model: modifyFields(model, {
        sheet: current =>
          SheetState.Failed({ maybeSheet: currentSheet(current) }),
      }),
    }),

    SucceededSubmitSignup: () => ({
      model: modifyFields(model, {
        name: () => '',
        email: () => '',
        website: () => '',
        submission: () => Submission.Done(),
      }),
      commands: [FocusDoneTitle(), FetchSheet()],
    }),

    FailedSubmitSignup: ({ message: failure }) => ({
      model: modifyFields(model, {
        submission: () => Submission.Rejected({ message: failure }),
      }),
    }),

    CompletedFocusDoneTitle: () => ({ model }),

    CompletedFocusNameInput: () => ({ model }),

    PressedScream: () =>
      model.screaming
        ? { model }
        : { model: modifyFields(model, { screaming: () => true }) },

    ReleasedScream: () =>
      model.screaming
        ? { model: modifyFields(model, { screaming: () => false }) }
        : { model },

    BlockedScreamMenu: () => ({ model }),
  })

const currentSheet = (state: SheetState): Option.Option<Sheet> =>
  SheetState.match(state, {
    Loading: () => Option.none(),
    Loaded: ({ sheet }) => Option.some(sheet),
    Failed: ({ maybeSheet }) => maybeSheet,
  })

// INIT

export const init: Runtime.ApplicationInit<Model, Message> = () => ({
  model: {
    name: '',
    email: '',
    website: '',
    sheet: SheetState.Loading(),
    submission: Submission.Editing(),
    screaming: false,
  },
  commands: [FetchSheet()],
})

// SUBSCRIPTION

/**
 * While the scream is held, let go on anything that ends the press away from
 * the sticker: a pointer lifted or cancelled anywhere, the window losing
 * focus, or the tab being hidden. Without this, a press that ends outside the
 * page could leave the mouth open.
 */
export const subscriptions = Subscription.make<Model, Message>()(entry => ({
  releaseScream: entry(
    { screaming: Schema.Boolean },
    {
      modelToDependencies: model => ({ screaming: model.screaming }),
      dependenciesToStream: ({ screaming }) =>
        Stream.when(
          Stream.mergeAll(
            [
              Subscription.fromEvent({
                target: window,
                type: 'pointerup',
                mapEvent: () => Message.ReleasedScream(),
              }),
              Subscription.fromEvent({
                target: window,
                type: 'pointercancel',
                mapEvent: () => Message.ReleasedScream(),
              }),
              Subscription.fromEvent({
                target: window,
                type: 'blur',
                mapEvent: () => Message.ReleasedScream(),
              }),
              Subscription.fromEvent({
                target: document,
                type: 'visibilitychange',
                mapEvent: () => Message.ReleasedScream(),
              }),
            ],
            { concurrency: 'unbounded' },
          ),
          Effect.sync(() => screaming),
        ),
    },
  ),
}))

// VIEW

const INSTAGRAM_HANDLE = 'jasminemancuso'
const INSTAGRAM_URL = `https://www.instagram.com/${INSTAGRAM_HANDLE}/`
const TAGLINE = 'Come as you are. Scream it out. Leave a little lighter.'

const STEPS: ReadonlyArray<string> = [
  'Gather',
  'Breathe',
  'Ground',
  'Scream',
  'Release',
  'Soothe',
  'Commune',
  'Share',
]

const STEP_SWATCHES: ReadonlyArray<string> = swatchImages(STEPS.length)

const SACRED_VERBS: ReadonlyArray<string> = ['come', 'scream', 'feel', 'release']

/** A ransom-note letter: the character, which magazine paper it is cut from (1–7), and its tilt in degrees. */
type Letter = readonly [string, number, number]

const COME: ReadonlyArray<Letter> = [
  ['C', 2, -6],
  ['O', 1, 4],
  ['M', 3, -2],
  ['E', 5, 7],
]
const AMPERSAND: ReadonlyArray<Letter> = [['&', 6, -9]]
const SCREAM: ReadonlyArray<Letter> = [
  ['S', 4, 3],
  ['C', 7, -5],
  ['R', 2, 2],
  ['E', 1, -3],
  ['A', 3, 6],
  ['M', 5, -4],
]
const WTF: ReadonlyArray<Letter> = [
  ['W', 1, -5],
  ['T', 3, 4],
  ['F', 5, -2],
]

/** Where one screamed-out letter lands: its centre and size, in the mouth's cqw. */
type Landing = readonly [centreX: number, centreY: number, size: number]

/**
 * The screamed-out letters: character, paper, tilt, extra spin as it falls,
 * and where it lands on phones, tablets and desktops. Positions are measured
 * from the letter's starting point inside the mouth (44% across, 40% down) in
 * percent of the mouth's width. They burst out up and to the right, past the
 * upper lip, into space each layout leaves free: on phones one arc from the
 * lip's right corner up the right edge of the screen, growing as it climbs
 * (the headline steps aside to make room); on tablets the gap to the right of
 * the headline and the mouth; on desktops the open space above the mouth.
 * None land on the teeth, the title or the headline, and all stay on screen.
 */
const AAAH: ReadonlyArray<
  readonly [string, number, number, number, Landing, Landing, Landing]
> = [
  ['A', 1, -16, -70, [44, 5, 0.9], [40, -24, 0.8], [-5, -33, 0.8]],
  ['A', 2, 8, 55, [47, -3.7, 0.97], [56, -38, 0.85], [9, -36, 0.85]],
  ['A', 3, -6, -95, [49.5, -13.1, 1.03], [48, -58, 0.9], [22.5, -35, 0.9]],
  ['A', 6, 14, 80, [51, -23.1, 1.1], [63, -55, 1], [35, -32, 1]],
  ['A', 7, -10, -60, [52.5, -33.7, 1.17], [58, -71, 1], [46, -27, 1.1]],
  ['H', 5, 12, 110, [53, -44.9, 1.23], [64, -20, 1.1], [55, -15, 1.2]],
  ['!', 1, -18, -130, [53.5, -56.7, 1.3], [64, -3, 1.2], [57, 1, 1.3]],
]

const round = (value: number): number => Math.round(value * 10) / 10

/** Half the unscaled letter tile, to turn a centre into a top-left corner. */
const LETTER_HALF_WIDTH = 4.6
const LETTER_HALF_HEIGHT = 5

const landingStyle = (
  suffix: string,
  [centreX, centreY, size]: Landing,
): Record<string, string> => ({
  [`--x${suffix}`]: `${round(centreX - LETTER_HALF_WIDTH)}cqw`,
  [`--y${suffix}`]: `${round(centreY - LETTER_HALF_HEIGHT)}cqw`,
  [`--size${suffix}`]: `${size}`,
})

const isScreamKey = (key: string): boolean => key === ' ' || key === 'Enter'

export const view = (model: Model, h: HtmlBuilder<Message>): Document => ({
  title: 'Scream Club',
  body: h.div(
    [h.Class('page')],
    [
      h.a([h.Class('skip'), h.Href('#sheet')], ['Skip to the sign-up sheet']),
      heroView(model, h),
      h.main(
        [],
        [aboutView(h), stepsView(h), forestView(h), sheetView(model, h)],
      ),
      footerView(h),
    ],
  ),
})

// ART HELPERS

/**
 * A decorative image: empty alt, so screen readers skip it. The art is inline
 * data, so there is nothing to lazy-load; the browser only rasterises it when
 * it comes near the viewport.
 */
const artView = (
  className: string,
  src: string,
  h: HtmlBuilder<Message>,
): Html =>
  h.img([h.Class(className), h.Src(src), h.Alt(''), h.Decoding('async')])

const starIconView = (
  className: string,
  index: number,
  h: HtmlBuilder<Message>,
): Html =>
  h.svg(
    [h.Class(className), h.ViewBox('0 0 100 100'), h.AriaHidden(true)],
    [h.path([h.D(STAR_PATHS[index] ?? '')])],
  )

const tapeView = (className: string, h: HtmlBuilder<Message>): Html =>
  h.span([h.Class(`tape ${className}`), h.AriaHidden(true)], [])

const lettersView = (
  letters: ReadonlyArray<Letter>,
  h: HtmlBuilder<Message>,
): Html =>
  h.span(
    [h.Class('word')],
    letters.map(([character, paper, tilt]) =>
      h.span(
        [h.Class(`letter paper-${paper}`), h.Style({ '--tilt': `${tilt}deg` })],
        [h.span([], [character])],
      ),
    ),
  )

const handleView = (className: string, h: HtmlBuilder<Message>): Html =>
  h.a(
    [
      h.Class(className),
      h.Href(INSTAGRAM_URL),
      h.Target('_blank'),
      h.Rel('noopener'),
    ],
    [`@${INSTAGRAM_HANDLE}`],
  )

// HERO

const eventText = (
  sheet: SheetState,
  pick: (sheet: Sheet) => Option.Option<string>,
  fallback: string,
): string =>
  sheet._tag === 'Loading'
    ? '\u00a0'
    : Option.getOrElse(Option.flatMap(currentSheet(sheet), pick), () => fallback)

const heroView = (model: Model, h: HtmlBuilder<Message>): Html => {
  const date = eventText(model.sheet, ({ event }) => event.date, 'Date TBD')
  const location = eventText(
    model.sheet,
    ({ event }) => event.location,
    'Location TBD',
  )

  return h.header(
    [h.Class(model.screaming ? 'hero is-screaming' : 'hero')],
    [
      artView('edge-star hero-star-a', starImage(1), h),
      artView('edge-star hero-star-b', starImage(4, true), h),
      h.div(
        [h.Class('hero-grid')],
        [
          h.div([h.Class('hero-top')], [handleView('handle', h)]),
          h.p(
            [h.Class('ransom ransom-hero')],
            [
              h.span([h.Class('sr-only')], ['Come & Scream']),
              h.span(
                [h.Class('ransom-letters'), h.AriaHidden(true)],
                [
                  lettersView(COME, h),
                  lettersView(AMPERSAND, h),
                  lettersView(SCREAM, h),
                ],
              ),
            ],
          ),
          mouthView(h),
          h.div(
            [h.Class('ticket-wrap')],
            [
              tapeView('ticket-tape', h),
              h.div(
                [h.Class('ticket')],
                [
                  h.p([h.Class('when')], [date]),
                  h.p(
                    [h.Class('where')],
                    [
                      h.span([h.Class('label')], [location]),
                      starIconView('dot-star', 2, h),
                      h.span([h.Class('women-only')], ['Women only']),
                    ],
                  ),
                ],
              ),
            ],
          ),
          h.p(
            [h.Class('tagline')],
            [
              'Come as you are. ',
              h.em([], ['Scream it out.']),
              ' Leave a little lighter.',
            ],
          ),
          h.div(
            [h.Class('cta-row')],
            [
              h.a(
                [h.Class('cta'), h.Href('#sheet')],
                [starIconView('cta-star', 5, h), 'Put me on the list'],
              ),
            ],
          ),
        ],
      ),
    ],
  )
}

/**
 * The paper mouth with the h1 inside it, and the hold-to-scream sticker.
 * Holding the sticker (pointer, or Space / Enter) sets `screaming`; the
 * `.is-screaming` class on the hero drops the lower jaw (carrying "Club" on
 * the tongue), lifts the upper one, stretches the throat and throws the
 * cut-out letters out of the mouth to their landing spots. Letting go closes
 * the mouth, and the letters fall away like dropped paper, spinning and
 * fading only at the end. Lifting, leaving, cancelling or blurring lets go,
 * and the `releaseScream` subscription catches anything that happens off the
 * sticker.
 *
 * The button box never moves while held, so the pointer stays on it; only
 * its inner face tilts and squashes.
 */
const mouthView = (h: HtmlBuilder<Message>): Html => {
  // Always release, rather than only when the model says we are screaming:
  // a quick press-and-slide can leave before the pressed state has rendered.
  const release = (): Option.Option<Message> =>
    Option.some(Message.ReleasedScream())

  return h.div(
    [h.Class('mouth-wrap')],
    [
      h.div(
        [h.Class('mouth')],
        [
          artView('mouth-layer mouth-throat', MOUTH_THROAT_IMAGE, h),
          artView('mouth-layer jaw-lower', MOUTH_LOWER_IMAGE, h),
          artView('mouth-layer jaw-upper', MOUTH_UPPER_IMAGE, h),
          h.h1(
            [h.Class('mouth-title')],
            [
              h.span([h.Class('mouth-top')], ['Scream']),
              ' ',
              h.span([h.Class('mouth-bottom')], ['Club']),
            ],
          ),
          h.div(
            [h.Class('aaah'), h.AriaHidden(true)],
            AAAH.map(([character, paper, tilt, spin, phone, tablet, desktop], index) =>
              h.span(
                [
                  h.Class('fly'),
                  h.Style({
                    ...landingStyle('', phone),
                    ...landingStyle('-tablet', tablet),
                    ...landingStyle('-desktop', desktop),
                    '--spin': `${spin}deg`,
                    '--delay': `${index * 80}ms`,
                  }),
                ],
                [
                  h.span(
                    [
                      h.Class(`letter paper-${paper}`),
                      h.Style({ '--tilt': `${tilt}deg` }),
                    ],
                    [h.span([], [character])],
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
      h.button(
        [
          h.Class('hold'),
          h.Type('button'),
          h.OnPointerDown((_pointerType, button) =>
            button === 0 ? Option.some(Message.PressedScream()) : Option.none(),
          ),
          h.OnPointerUp(release),
          h.OnPointerLeave(release),
          h.OnTouchCancel(Message.ReleasedScream()),
          h.OnContextMenu(Message.BlockedScreamMenu()),
          h.OnBlur(Message.ReleasedScream()),
          h.OnKeyDownPreventDefault(key =>
            isScreamKey(key)
              ? Option.some(Message.PressedScream())
              : Option.none(),
          ),
          h.OnKeyUpPreventDefault(key =>
            isScreamKey(key)
              ? Option.some(Message.ReleasedScream())
              : Option.none(),
          ),
        ],
        [
          h.span(
            [h.Class('hold-face')],
            [
              artView('hold-star', HOLD_STAR_IMAGE, h),
              h.span([h.Class('hold-label')], ['Hold to scream']),
            ],
          ),
        ],
      ),
    ],
  )
}

// WTF

const aboutView = (h: HtmlBuilder<Message>): Html =>
  h.section(
    [h.Class('wtf'), h.AriaLabelledBy('wtf-title')],
    [
      h.div(
        [h.Class('wrap wtf-grid')],
        [
          h.div(
            [h.Class('wtf-card-wrap')],
            [
              tapeView('wtf-tape-a', h),
              tapeView('wtf-tape-b', h),
              h.div(
                [h.Class('wtf-card')],
                [
                  h.h2(
                    [h.Id('wtf-title')],
                    [
                      h.span(
                        [h.Class('ransom ransom-wtf'), h.AriaHidden(true)],
                        [lettersView(WTF, h)],
                      ),
                      h.span([h.Class('sr-only')], ['WTF ']),
                      h.span(
                        [h.Class('wtf-sub')],
                        ['is ', h.span([h.Class('wtf-name')], ['Scream Club?'])],
                      ),
                    ],
                  ),
                  h.p(
                    [h.Class('wtf-body')],
                    [
                      'Meet in the woods and collectively scream. Set an intention, breathe, ',
                      h.em([], ['scream']),
                      ' and release your burdens. Together, and alone. Share tea and feelings after. Feel a little lighter. Connect and commune together.',
                    ],
                  ),
                ],
              ),
            ],
          ),
          h.div(
            [h.Class('belong-wrap')],
            [
              tapeView('belong-tape', h),
              artView('edge-star wtf-star', starImage(7), h),
              h.div(
                [h.Class('belong')],
                [
                  h.p(
                    [],
                    [
                      'Scream Club is a women-centered space, open to cis and trans women, and anyone who identifies as a woman.',
                    ],
                  ),
                  h.p(
                    [h.Class('scribble')],
                    ['You don’t need to look a certain way to belong.'],
                  ),
                ],
              ),
            ],
          ),
        ],
      ),
    ],
  )

// A SOMATIC EXPERIENCE

const stepsView = (h: HtmlBuilder<Message>): Html =>
  h.section(
    [h.Class('somatic torn-top'), h.AriaLabelledBy('steps-title')],
    [
      h.div(
        [h.Class('wrap')],
        [
          h.h2(
            [h.Id('steps-title'), h.Class('steps-title')],
            ['A somatic ', h.span([h.Class('steps-title-end')], ['experience'])],
          ),
          h.ol(
            [h.Class('steps')],
            STEPS.map((step, index) =>
              h.li(
                [h.Class('step')],
                [
                  artView('swatch', STEP_SWATCHES[index] ?? '', h),
                  h.span(
                    [h.Class('step-number'), h.AriaHidden(true)],
                    [`0${index + 1}`],
                  ),
                  h.span([h.Class('step-name')], [step]),
                ],
              ),
            ),
          ),
        ],
      ),
    ],
  )

// WOMEN · FOREST · SCREAM

/** Small star stickers for the open sky on wide screens (star index each). */
const SKY_STARS: ReadonlyArray<number> = [6, 9, 0, 11, 4]

const forestView = (h: HtmlBuilder<Message>): Html =>
  h.section(
    [h.Class('forest torn-top'), h.AriaLabelledBy('forest-title')],
    [
      h.div([h.Class('sky'), h.AriaHidden(true)], []),
      h.div([h.Class('moon'), h.AriaHidden(true)], []),
      ...SKY_STARS.map((index, order) =>
        artView(`sky-star sky-star-${order + 1}`, starImage(index, order % 2 === 1), h),
      ),
      artView('treeline', TREELINE_IMAGE, h),
      h.div(
        [h.Class('wrap forest-grid')],
        [
          h.div(
            [h.Class('sacred')],
            [
              h.h2(
                [h.Id('forest-title'), h.Class('forest-title')],
                [
                  h.span([h.Class('scrap scrap-women')], ['Women']),
                  h.span([h.Class('sr-only')], [' · ']),
                  h.span([h.Class('scrap scrap-forest')], ['Forest']),
                  h.span([h.Class('sr-only')], [' · ']),
                  h.span([h.Class('scrap scrap-scream')], ['Scream']),
                ],
              ),
              h.p([h.Class('sacred-lead')], ['A sacred space where women can']),
              h.ul(
                [h.Class('together')],
                SACRED_VERBS.map(verb =>
                  h.li([], [h.span([h.Class('verb')], [verb]), ' together.']),
                ),
              ),
            ],
          ),
          artView('ring', RING_IMAGE, h),
        ],
      ),
    ],
  )

// SIGN-UP SHEET

const sheetView = (model: Model, h: HtmlBuilder<Message>): Html =>
  h.section(
    [h.Class('signup torn-top'), h.Id('sheet'), h.AriaLabelledBy('sheet-title')],
    [
      h.div(
        [h.Class('wrap')],
        [
          h.div(
            [h.Class('board')],
            [
              h.div([h.Class('backing backing-brick'), h.AriaHidden(true)], []),
              h.div([h.Class('backing backing-sage'), h.AriaHidden(true)], []),
              artView('edge-star sheet-star-a', starImage(11), h),
              artView('edge-star sheet-star-b', starImage(8, true), h),
              h.div(
                [h.Class('sheet-wrap')],
                [
                  h.div(
                    [h.Class('sheet')],
                    [
                      h.h2(
                        [h.Class('sheet-title'), h.Id('sheet-title')],
                        ['Sign-up sheet'],
                      ),
                      h.p(
                        [h.Class('sheet-sub')],
                        ['Add your name. We’ll email you the details.'],
                      ),
                      model.submission._tag === 'Done'
                        ? doneView(h)
                        : formView(model, h),
                      h.div(
                        [h.Class('sheet-list')],
                        [
                          listHeadView(model.sheet, h),
                          namesView(currentSheet(model.sheet), h),
                          loadErrorView(model.sheet, h),
                        ],
                      ),
                    ],
                  ),
                  tapeView('sheet-tape-a', h),
                  tapeView('sheet-tape-b', h),
                  tapeView('sheet-tape-c', h),
                ],
              ),
            ],
          ),
        ],
      ),
    ],
  )

const formView = (model: Model, h: HtmlBuilder<Message>): Html =>
  h.form(
    [h.Class('signup-form'), h.OnSubmit(Message.SubmittedForm())],
    [
      h.label(
        [h.Class('field')],
        [
          h.span([h.Class('field-label')], ['Your name']),
          h.input([
            h.Id(NAME_INPUT_ID),
            h.Name('name'),
            h.Type('text'),
            h.Autocomplete('name'),
            h.Maxlength(MAX_NAME_CHARS),
            h.Required(true),
            h.Value(model.name),
            h.OnInput(value => Message.UpdatedName({ value })),
          ]),
        ],
      ),
      h.label(
        [h.Class('field')],
        [
          h.span([h.Class('field-label')], ['Email']),
          h.input([
            h.Name('email'),
            h.Type('email'),
            h.Placeholder('you@example.com'),
            h.Autocomplete('email'),
            h.Maxlength(MAX_EMAIL_CHARS),
            h.Required(true),
            h.Value(model.email),
            h.OnInput(value => Message.UpdatedEmail({ value })),
          ]),
        ],
      ),
      h.div(
        [h.Class('trap'), h.AriaHidden(true)],
        [
          h.label(
            [],
            [
              'Website ',
              h.input([
                h.Name('website'),
                h.Type('text'),
                h.Tabindex(-1),
                h.Autocomplete('off'),
                h.Value(model.website),
                h.OnInput(value => Message.UpdatedWebsite({ value })),
              ]),
            ],
          ),
        ],
      ),
      h.div(
        [h.Class('form-actions')],
        [
          h.button(
            [
              h.Class('btn'),
              h.Type('submit'),
              h.Disabled(model.submission._tag === 'Submitting'),
            ],
            [starIconView('btn-star', 7, h), 'Put me on the list'],
          ),
        ],
      ),
      model.submission._tag === 'Rejected'
        ? h.p([h.Class('error'), h.Role('alert')], [model.submission.message])
        : h.empty,
    ],
  )

const doneView = (h: HtmlBuilder<Message>): Html =>
  h.div(
    [h.Class('done-wrap')],
    [
      tapeView('done-tape', h),
      h.div(
        [h.Class('done')],
        [
          starIconView('done-stamp', 9, h),
          h.h3([h.Id(DONE_TITLE_ID), h.Tabindex(-1)], ["You're on the list"]),
          h.p([], ['Keep an eye on your inbox for a confirmation.']),
          h.button(
            [
              h.Class('again'),
              h.Type('button'),
              h.OnClick(Message.ClickedAddSomeoneElse()),
            ],
            ['Add someone else'],
          ),
        ],
      ),
    ],
  )

const countLabel = (sheet: SheetState): string =>
  Option.match(currentSheet(sheet), {
    onNone: () => '',
    onSome: ({ count }) => (count === 0 ? 'Be the first' : `${count} so far`),
  })

const listHeadView = (sheet: SheetState, h: HtmlBuilder<Message>): Html => {
  const count = countLabel(sheet)
  return h.div(
    [h.Class('list-head')],
    [
      h.h3([h.Class('list-title')], ['On the list']),
      count === '' ? h.empty : h.span([h.Class('count')], [count]),
    ],
  )
}

const namesView = (
  maybeSheet: Option.Option<Sheet>,
  h: HtmlBuilder<Message>,
): Html => {
  const names = Option.match(maybeSheet, {
    onNone: (): ReadonlyArray<string> => [],
    onSome: sheet => sheet.names,
  })
  const rows = Math.max(MIN_ROWS, names.length + SPARE_ROWS)

  return h.ol(
    [h.Class('names')],
    Array.makeBy(rows, index =>
      Option.match(Array.get(names, index), {
        onNone: () =>
          h.li([h.Class('open'), h.AriaHidden(true)], ['\u00a0']),
        onSome: name => h.li([], [h.span([], [name])]),
      }),
    ),
  )
}

const loadErrorView = (sheet: SheetState, h: HtmlBuilder<Message>): Html =>
  sheet._tag === 'Failed'
    ? h.p(
        [h.Class('load-error'), h.Role('status')],
        ["The sheet couldn't load. Refresh to try again."],
      )
    : h.empty

// FOOTER

const footerView = (h: HtmlBuilder<Message>): Html =>
  h.footer(
    [h.Class('foot torn-top')],
    [
      artView('edge-star foot-star', starImage(2), h),
      artView('chain', CHAIN_IMAGE, h),
      h.div(
        [h.Class('wrap foot-grid')],
        [
          h.div(
            [],
            [
              h.p([h.Class('foot-name')], ['Scream Club']),
              handleView('foot-handle', h),
            ],
          ),
          h.p([h.Class('foot-tag')], [TAGLINE]),
        ],
      ),
    ],
  )
