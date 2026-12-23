//! Server lyrics as LRC, "[01:02.500] words" per line, or as plain text.

use std::time::Duration;

/// How long a server may take over lyrics before another source is tried.
pub const TIMEOUT: Duration = Duration::from_secs(10);

/// One line of lyrics; `start_ms` is `None` when it is not timed.
#[derive(Debug)]
pub struct ServerLine<'a> {
    pub start_ms: Option<f64>,
    pub text: &'a str,
}

fn format_line(start_ms: f64, text: &str) -> String {
    let minutes = (start_ms / 60_000.0).floor();
    let seconds = (start_ms % 60_000.0) / 1000.0;
    format!("[{minutes:02.0}:{seconds:06.3}] {text}")
}

/// `None` when no line has words, so that another source can be tried.
pub fn join_lines(lines: &[ServerLine<'_>]) -> Option<String> {
    if lines.iter().all(|line| line.text.trim().is_empty()) {
        return None;
    }
    let joined: Vec<String> = lines
        .iter()
        .map(|line| match line.start_ms {
            Some(start_ms) => format_line(start_ms, line.text),
            None => line.text.to_owned(),
        })
        .map(|line| line.trim_end().to_owned())
        .collect();
    Some(joined.join("\n").trim().to_owned())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn writes_timed_lines_as_lrc() {
        // Given two timed lines
        let lines = [
            ServerLine {
                start_ms: Some(0.0),
                text: "First line",
            },
            ServerLine {
                start_ms: Some(62_500.0),
                text: "Second line",
            },
        ];

        // When they are joined
        let lyrics = join_lines(&lines);

        // Then each keeps the moment it is sung
        assert_eq!(
            lyrics.as_deref(),
            Some("[00:00.000] First line\n[01:02.500] Second line")
        );
    }

    #[test]
    fn treats_lines_without_any_words_as_missing() {
        // Given only a timed pause
        let lines = [ServerLine {
            start_ms: Some(0.0),
            text: "",
        }];

        // When it is joined
        let lyrics = join_lines(&lines);

        // Then there are no lyrics
        assert_eq!(lyrics, None);
    }
}
