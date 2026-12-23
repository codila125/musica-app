//! Runs slow work away from the window and brings the answer back to the state.

use std::fmt;
#[cfg(test)]
use std::sync::{Arc, Mutex};

use rune::{AppHandle, Tx};

use crate::state::State;

/// What to do with an answer once it is back on the window's own thread.
#[cfg(test)]
pub type Apply = Box<dyn FnOnce(&mut State, &mut Tx) + Send>;

#[derive(Clone, Default)]
pub enum Executor {
    /// Work runs on worker threads.
    Window(AppHandle<State>),
    /// Work runs at once; its answers wait here until a test collects them.
    #[cfg(test)]
    Test(Arc<Mutex<Vec<Apply>>>),
    /// Work is dropped: for pictures of the app taken without a window.
    #[default]
    Still,
}

impl fmt::Debug for Executor {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("Executor")
    }
}

impl Executor {
    /// Runs `work` in the background, then `apply` with its answer on the window's thread.
    pub fn run<T: Send + 'static>(
        &self,
        work: impl FnOnce() -> T + Send + 'static,
        apply: impl FnOnce(&mut State, T, &mut Tx) + Send + 'static,
    ) {
        match self {
            Self::Window(handle) => {
                let handle = handle.clone();
                let spawned = rune::task::spawn("musica work", move || {
                    let answer = work();
                    handle.update(move |state, tx| apply(state, answer, tx));
                });
                if let Err(error) = spawned {
                    log::error!("could not start background work: {error}");
                }
            }
            #[cfg(test)]
            Self::Test(answers) => {
                let answer = work();
                answers
                    .lock()
                    .expect("no test thread panicked")
                    .push(Box::new(move |state, tx| apply(state, answer, tx)));
            }
            Self::Still => {}
        }
    }
}
