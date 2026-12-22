//! Places to type: labelled fields, passwords and searches.

use rune::{Cursor, El, TextEdit, Tx, col, el, row, text_input};

use super::button::IconButton;
use super::palette::Ink;
use super::picture_files::{Glyph, Material};
use super::surface::Availability;
use super::theme::{PAGE_MARGIN, Theme};
use super::words::Lettering;

const FIELD_HEIGHT: f32 = 58.0;
const FIELD_RADIUS: f32 = 16.0;
const OUTLINE_WIDTH: f32 = 2.0;
const REVEAL_PADDING: f32 = 6.0;
const INPUT_HEIGHT: f32 = 24.0;

const SEARCH_ROW_HEIGHT: f32 = 66.0;
const SEARCH_HEIGHT: f32 = 50.0;
const SEARCH_ROW_GAP: f32 = 16.0;
const SEARCH_GAP: f32 = 10.0;
const SEARCH_PADDING: (f32, f32) = (16.0, 3.0);
const SELECTION_STRENGTH: f32 = 0.28;

/// What a labelled field remembers.
#[derive(Clone, Debug, Default)]
pub struct FieldState {
    pub edit: TextEdit,
    is_focused: bool,
    is_revealed: bool,
}

impl FieldState {
    /// A field that is filled in already, for tests and pictures of the app.
    #[cfg(debug_assertions)]
    pub fn new(text: impl Into<String>) -> Self {
        Self {
            edit: TextEdit::new(text),
            ..Self::default()
        }
    }

    pub fn text(&self) -> &str {
        &self.edit.text
    }
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum FieldKind {
    #[default]
    Plain,
    /// Hides what is typed and offers a button that shows it.
    Password,
}

/// A labelled field whose outline turns to sunlight while typing.
#[derive(Clone, Copy, Debug)]
pub struct TextField<'a> {
    /// Shown above the words, and the field's key.
    pub label: &'static str,
    pub kind: FieldKind,
    pub state: &'a FieldState,
}

/// Finds a field's state in the app's state.
pub type FieldOf<S> = fn(&mut S) -> &mut FieldState;

impl TextField<'_> {
    pub fn show<S: 'static>(
        self,
        theme: &Theme,
        field: FieldOf<S>,
        on_submit: impl Fn(&mut S, &mut Tx) + 'static,
    ) -> El {
        let outline = if self.state.is_focused {
            Material::Sun
        } else {
            Material::Outline
        };
        let words = col()
            .grow(1.0)
            .shrink()
            .child(theme.words(self.label, Lettering::Caption, Ink::TextSecondary))
            .child(self.input(theme, field, on_submit));
        let inside = theme
            .surface(Material::Cloth, FIELD_RADIUS - OUTLINE_WIDTH)
            .w_full()
            .h_full()
            .items_center()
            .pl(FIELD_RADIUS)
            .pr(REVEAL_PADDING)
            .child(words)
            .children((self.kind == FieldKind::Password).then(|| self.reveal(theme, field)));
        theme
            .surface(outline, FIELD_RADIUS)
            .w_full()
            .h(FIELD_HEIGHT)
            .padding(OUTLINE_WIDTH)
            .child(inside)
    }

    fn input<S: 'static>(
        &self,
        theme: &Theme,
        field: FieldOf<S>,
        on_submit: impl Fn(&mut S, &mut Tx) + 'static,
    ) -> El {
        let input = theme
            .input(&self.state.edit)
            .key(self.label)
            .label(self.label)
            .w_full()
            .h(INPUT_HEIGHT)
            .on_edit(move |state: &mut S| &mut field(state).edit)
            .on_focus_change(move |state: &mut S, is_focused, _| {
                field(state).is_focused = is_focused;
            })
            .on_submit(on_submit);
        match self.kind {
            FieldKind::Plain => input,
            FieldKind::Password => input.secure().revealed(self.state.is_revealed),
        }
    }

    fn reveal<S: 'static>(&self, theme: &Theme, field: FieldOf<S>) -> El {
        let (glyph, label) = if self.state.is_revealed {
            (Glyph::VisibilityOff, "Hide password")
        } else {
            (Glyph::Visibility, "Show password")
        };
        IconButton::new(glyph, label).ink(Ink::TextSecondary).show(
            theme,
            move |state: &mut S, _| {
                let field = field(state);
                field.is_revealed = !field.is_revealed;
            },
        )
    }
}

/// What a search field does. Plain functions, so they can be handed on freely.
#[derive(Debug)]
pub struct SearchActions<S> {
    pub edit: fn(&mut S) -> &mut TextEdit,
    /// Runs after every change to the words.
    pub changed: fn(&mut S, &mut Tx),
    /// Runs when Return is pressed.
    pub submitted: fn(&mut S, &mut Tx),
    pub cancelled: fn(&mut S, &mut Tx),
}

/// The search bar that takes a page header's place while searching. Escape leaves it.
#[derive(Clone, Copy, Debug)]
pub struct SearchField<'a> {
    pub query: &'a TextEdit,
    pub placeholder: &'static str,
}

impl SearchField<'_> {
    /// The key of the words being typed, to give them the keyboard when the search opens.
    pub const KEY: &'static str = "search field";

    pub fn show<S: 'static>(self, theme: &Theme, actions: &SearchActions<S>) -> El {
        let SearchActions {
            edit,
            changed,
            submitted,
            cancelled,
        } = *actions;
        let input = theme
            .input(self.query)
            .key(Self::KEY)
            .label(self.placeholder)
            .placeholder(self.placeholder, theme.color(Ink::TextSecondary))
            .grow(1.0)
            .shrink()
            .on_edit(edit)
            .on_input_change(changed)
            .on_submit(submitted);
        let clear = (!self.query.text.is_empty()).then(|| {
            IconButton::new(Glyph::Close, "Clear search")
                .glyph_size(21.0)
                .ink(Ink::TextSecondary)
                .show(theme, move |state: &mut S, tx| {
                    edit(state).clear();
                    changed(state, tx);
                })
        });
        let pill = theme
            .surface(Material::Surface, SEARCH_HEIGHT / 2.0)
            .grow(1.0)
            .shrink()
            .h(SEARCH_HEIGHT)
            .items_center()
            .gap(SEARCH_GAP)
            .pl(SEARCH_PADDING.0)
            .pr(SEARCH_PADDING.1)
            .child(theme.glyph(Glyph::Search, 22.0, Ink::TextSecondary))
            .child(input)
            .children(clear);
        let cancel = el()
            .h(SEARCH_HEIGHT)
            .items_center()
            .child(theme.whole_words("Cancel", Lettering::Name, Ink::Selected));
        row()
            .w_full()
            .h(SEARCH_ROW_HEIGHT)
            .items_center()
            .gap(SEARCH_ROW_GAP)
            .px(PAGE_MARGIN)
            .on_escape(cancelled)
            .child(pill)
            .child(
                theme
                    .pressable(cancel, Availability::Ready, cancelled)
                    .key("Cancel")
                    .label("Cancel"),
            )
    }
}

impl Theme {
    /// One line to type in, in the palette's colours.
    fn input(&self, edit: &TextEdit) -> El {
        text_input(edit, Lettering::Input.style())
            .single_line()
            .color(self.color(Ink::Text))
            .caret(
                self.color(Ink::Accent),
                self.color(Ink::Accent).alpha(SELECTION_STRENGTH),
            )
            .cursor(Cursor::Text)
    }
}

impl<S> Clone for SearchActions<S> {
    fn clone(&self) -> Self {
        *self
    }
}

impl<S> Copy for SearchActions<S> {}
