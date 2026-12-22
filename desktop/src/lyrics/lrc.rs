//! LRC lyrics, "[01:02.50] words" per line, and which line is being sung.

/// Playback time arrives a few times a second; leading by this keeps the highlight on the beat.
const HIGHLIGHT_LEAD_SECONDS: f64 = 0.25;

/// One sung line. Empty text marks a pause between verses.
#[derive(Clone, Debug, PartialEq)]
pub struct LyricLine {
    pub start_seconds: f64,
    pub text: String,
}

fn is_number(text: &str) -> bool {
    !text.is_empty() && text.bytes().all(|byte| byte.is_ascii_digit())
}

/// Reads "mm:ss" or "mm:ss.fraction".
fn seconds(timing: &str) -> Option<f64> {
    let (minutes, seconds) = timing.split_once(':')?;
    let (whole, fraction) = seconds.split_once('.').unwrap_or((seconds, "0"));
    if ![minutes, whole, fraction].into_iter().all(is_number) {
        return None;
    }
    Some(minutes.parse::<f64>().ok()? * 60.0 + seconds.parse::<f64>().ok()?)
}

/// Removes the "<mm:ss.ff>" marks some files put before each word.
fn without_word_timings(words: &str) -> String {
    let mut kept = String::new();
    let mut rest = words;
    while let Some((before, after)) = rest.split_once('<') {
        kept.push_str(before);
        match after.split_once('>') {
            Some((timing, tail)) if seconds(timing).is_some() => rest = tail.trim_start(),
            _ => {
                kept.push('<');
                rest = after;
            }
        }
    }
    kept.push_str(rest);
    kept.trim().to_owned()
}

/// A line may list several moments at which the same words are sung.
fn parse_line(line: &str) -> Vec<LyricLine> {
    let mut starts = Vec::new();
    let mut rest = line.trim_start();
    while let Some((timing, after)) = rest.strip_prefix('[').and_then(|tag| tag.split_once(']'))
        && let Some(start) = seconds(timing)
    {
        starts.push(start);
        rest = after.trim_start();
    }
    let text = without_word_timings(rest);
    starts
        .into_iter()
        .map(|start_seconds| LyricLine {
            start_seconds,
            text: text.clone(),
        })
        .collect()
}

/// The timed lines in song order, or `None` when the text has no timings.
pub fn parse(text: &str) -> Option<Vec<LyricLine>> {
    let mut lines: Vec<LyricLine> = text.lines().flat_map(parse_line).collect();
    lines.sort_by(|left, right| left.start_seconds.total_cmp(&right.start_seconds));
    (!lines.is_empty()).then_some(lines)
}

/// The line being sung at `seconds`, or `None` before the first one starts.
pub fn active_line(lines: &[LyricLine], seconds: f64) -> Option<usize> {
    lines
        .iter()
        .rposition(|line| line.start_seconds <= seconds + HIGHLIGHT_LEAD_SECONDS)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn line(start_seconds: f64, text: &str) -> LyricLine {
        LyricLine {
            start_seconds,
            text: text.to_owned(),
        }
    }

    #[test]
    fn reads_each_line_with_the_second_it_starts_at() {
        // Given lyrics with timings
        let text = "[00:01.50] First line\r\n[01:02.25]Second line";

        // When they are parsed
        let lines = parse(text);

        // Then every line knows when it is sung
        let expected = vec![line(1.5, "First line"), line(62.25, "Second line")];
        assert_eq!(lines, Some(expected));
    }

    #[test]
    fn repeats_a_line_with_several_timings_in_song_order() {
        // Given a chorus written once with two timings
        let text = "[00:03.00][00:09.00] Chorus\n[00:06.00] Verse";

        // When the lyrics are parsed
        let lines = parse(text).expect("timed");

        // Then the chorus appears at both moments
        let words: Vec<&str> = lines.iter().map(|line| line.text.as_str()).collect();
        assert_eq!(words, ["Chorus", "Verse", "Chorus"]);
    }

    #[test]
    fn leaves_out_song_details_and_word_timings() {
        // Given lyrics with a header and per-word timings
        let text = "[ar:Artist One]\n[00:01.00] <00:01.00> First <00:01.40> line <3";

        // When they are parsed
        let lines = parse(text);

        // Then only the readable line remains
        assert_eq!(lines, Some(vec![line(1.0, "First line <3")]));
    }

    #[test]
    fn reports_plain_lyrics_as_having_no_timings() {
        // Given lyrics without timings
        let text = "[Chorus]\nFirst line";

        // When they are parsed
        let lines = parse(text);

        // Then there is nothing to follow
        assert_eq!(lines, None);
    }

    #[test]
    fn highlights_the_line_being_sung() {
        // Given two lines
        let lines = [line(5.0, "First"), line(10.0, "Second")];

        // When asked during the intro, between them, just before and after the last
        let active = [1.0, 8.0, 9.8, 200.0].map(|time| active_line(&lines, time));

        // Then the highlight follows, slightly ahead
        assert_eq!(active, [None, Some(0), Some(1), Some(1)]);
    }
}
