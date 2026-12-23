//! Opening Musica when the listener signs in to the computer.

use rune::{LoginItemOptions, LoginItemStatus, Tx, login_item};

use crate::platform::paths::APPLICATION_ID;
use crate::state::State;

fn options() -> LoginItemOptions {
    LoginItemOptions::new()
        .app_id(APPLICATION_ID)
        .display_name("Musica")
}

impl State {
    pub(super) fn look_up_startup(&self) {
        self.executor.run(
            || login_item::status_with(&options()).is_enabled(),
            |state, is_enabled, _| state.system.is_startup_item = is_enabled,
        );
    }

    pub fn set_startup(&mut self, is_enabled: bool) {
        self.system.is_startup_item = is_enabled;
        self.executor.run(
            move || login_item::set_enabled_with(is_enabled, &options()),
            move |state, answer, tx| match answer {
                Ok(status) => state.startup_changed((is_enabled, status), tx),
                Err(error) => {
                    log::warn!("opening at login was not changed: {error}");
                    state.system.is_startup_item = !is_enabled;
                    state.notify_failure("Couldn’t change what opens at login", tx);
                }
            },
        );
    }

    fn startup_changed(&mut self, (is_wanted, status): (bool, LoginItemStatus), tx: &mut Tx) {
        self.system.is_startup_item = status.is_enabled();
        if is_wanted && status == LoginItemStatus::RequiresApproval {
            self.notify_failure("Allow Musica under Login Items in your settings", tx);
        }
    }
}

#[cfg(test)]
mod tests {
    use rune::{LoginItemStatus, Tx};

    use crate::state::testing::Bench;

    #[test]
    fn stays_off_until_the_system_allows_it() {
        // Given a listener who switched it on
        let mut bench = Bench::new();
        bench.state.system.is_startup_item = true;

        // When the system wants to be asked first
        let answer = (true, LoginItemStatus::RequiresApproval);
        bench.state.startup_changed(answer, &mut Tx::default());

        // Then the switch goes back and the listener learns where to allow it
        assert!(!bench.state.system.is_startup_item);
        assert!(bench.state.notices.current().is_some());
    }
}
