//! The record on its side at the left of the window, with the tabs on its rim.

use std::f32::consts::FRAC_PI_2;

use rune::{El, Tx, col, el};

use super::layout::RAIL_PEAK;
use super::nav_icon::nav_icon;
use super::navigation::Navigation;
use super::tabs::Tab;
use crate::ui::horizon::{RimPoint, rim_angle_for, rim_point_at, rim_radius};
use crate::ui::motion::overshoot;
use crate::ui::palette::Ink;
use crate::ui::picture_files::Material;
use crate::ui::surface::Availability;
use crate::ui::theme::Theme;
use crate::ui::words::Lettering;

/// The picture is 1920 long and 620 deep, and its rim peaks 46 from its edge.
const PICTURE_LENGTH: f32 = 1920.0;
const PICTURE_DEPTH: f32 = 620.0;
const PICTURE_RIM: f32 = 46.0;

const SUN_RADIUS: f32 = 17.0;
/// The sun stands this far proud of the rim, so slightly more than half shows.
const SUN_LIFT: f32 = 2.0;

const TAB_WIDTH: f32 = 84.0;
const TAB_GAP: f32 = 3.0;
const TAB_PADDING: f32 = 5.0;
const TAB_RADIUS: f32 = 14.0;
/// Centres a tab's icon and label on its point of the rim.
const TAB_RISE: f32 = 23.0 + TAB_PADDING;
/// Keeps the label clear of the rim.
const TAB_INSET: f32 = 5.0;
const HALO_BLUR: f32 = 8.0;

const LARGEST_STEP: f32 = 116.0;
const STEP_SHARE: f32 = 0.14;

/// Distance between neighbouring tabs in a window this high.
pub fn tab_step(height: f32) -> f32 {
    (height * STEP_SHARE).min(LARGEST_STEP)
}

/// Where a tab sits on the rim, counted from the middle of the record.
fn tab_point(tab: Tab, height: f32) -> RimPoint {
    let places_from_middle = match tab {
        Tab::Home => -1.5,
        Tab::Offline => -0.5,
        Tab::Playlists => 0.5,
        Tab::Settings => 1.5,
    };
    let radius = rim_radius(height);
    rim_point_at(
        rim_angle_for(places_from_middle * tab_step(height), radius),
        radius,
    )
}

/// The record, the sun behind its rim at the open tab, and the tabs. As high as the window.
pub fn rail<S: 'static, Route>(
    theme: &Theme,
    (navigation, height): (&Navigation<Route>, f32),
    on_select: impl Fn(&mut S, Tab, &mut Tx) + Clone + 'static,
) -> El {
    let tabs = Tab::ALL.map(|tab| {
        let point = tab_point(tab, height);
        let on_select = on_select.clone();
        let content = tab_content(theme, tab, navigation);
        theme
            .pressable(content, Availability::Ready, move |state: &mut S, tx| {
                on_select(state, tab, tx);
            })
            .key(tab.label())
            .role("tab")
            .label(tab.label())
            .checked(navigation.tab() == tab)
            .absolute(
                RAIL_PEAK - point.drop - TAB_WIDTH - TAB_INSET,
                point.offset + height / 2.0 - TAB_RISE,
            )
    });
    el().key("rail")
        .role("tablist")
        .label("Pages")
        .absolute(0.0, 0.0)
        .w(RAIL_PEAK + SUN_RADIUS + SUN_LIFT)
        .h(height)
        .child(sun(theme, navigation.tab(), height))
        .child(record(theme, height))
        .children(tabs)
}

/// Turns about the middle of the record, so it glides along the rim to the open tab.
fn sun(theme: &Theme, tab: Tab, height: f32) -> El {
    let size = SUN_RADIUS * 2.0;
    let radius = rim_radius(height);
    let left = RAIL_PEAK + SUN_LIFT - SUN_RADIUS;
    let record_middle = (RAIL_PEAK - radius - left) / size;
    theme
        .disc(Material::SunSmall, size)
        .absolute(left, height / 2.0 - SUN_RADIUS)
        .origin(record_middle, 0.5)
        .rotate(tab_point(tab, height).angle)
        .rotate_motion(theme.motion.or_fade(overshoot()))
        .inert()
}

/// Cut by a real circle, so its rim stays sharp at any size.
fn record(theme: &Theme, height: f32) -> El {
    let radius = rim_radius(height);
    let scale = height / PICTURE_LENGTH;
    let depth = PICTURE_DEPTH * scale;
    // From the rim to the middle of the picture, which it is turned about.
    let inset = depth / 2.0 - PICTURE_RIM * scale;
    let picture = el()
        .absolute(radius * 2.0 - inset - height / 2.0, radius - depth / 2.0)
        .size(height, depth)
        .pixels(&theme.material(Material::Rail))
        .rotate(FRAC_PI_2);
    el().absolute(RAIL_PEAK - radius * 2.0, height / 2.0 - radius)
        .size(radius * 2.0, radius * 2.0)
        .radius(radius)
        .clip_rounded(radius)
        .inert()
        .child(picture)
}

fn tab_content<Route>(theme: &Theme, tab: Tab, navigation: &Navigation<Route>) -> El {
    let is_open = navigation.tab() == tab;
    let (lettering, ink) = if is_open {
        (Lettering::CaptionCurrent, Ink::OnRecordSelected)
    } else {
        (Lettering::Caption, Ink::OnRecord)
    };
    let label = theme.whole_words(tab.label(), lettering, ink).text_shadow(
        0.0,
        0.0,
        HALO_BLUR,
        theme.color(Ink::Halo),
    );
    col()
        .w(TAB_WIDTH)
        .items_center()
        .gap(TAB_GAP)
        .py(TAB_PADDING)
        .radius(TAB_RADIUS)
        .child(nav_icon(theme, tab, is_open.then(|| navigation.moves())))
        .child(label)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fits_all_tabs_in_the_smallest_window() {
        // Given the smallest window's height
        let height = 560.0;

        // When its tab distance is worked out
        let step = tab_step(height);

        // Then four tabs take less than its height, and no two touch
        assert!(step * 4.0 < height);
        assert!(step > TAB_RISE * 2.0);
    }

    #[test]
    fn mirrors_the_first_and_last_tab_around_the_middle_of_the_rim() {
        // Given a window's height
        let height = 820.0;

        // When the outer two tabs are placed
        let first = tab_point(Tab::Home, height);
        let last = tab_point(Tab::Settings, height);

        // Then they are equally far out and equally far from the peak
        assert!((first.offset + last.offset).abs() < 0.01);
        assert!((first.drop - last.drop).abs() < 0.01);
        assert!(first.drop > 0.0);
    }
}
