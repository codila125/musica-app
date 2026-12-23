use super::*;
use crate::state::testing::Bench;

fn details(error: &'static str) -> Details<'static> {
    Details {
        error,
        at_seconds: 1_796_722_200,
        system: "macOS 27.3 aarch64",
        stack: "0: musica_desktop::main",
    }
}

fn write_report(bench: &Bench, report: &str) {
    write_atomic(&bench.state.crash_report_path(), report.as_bytes()).expect("written");
}

#[test]
fn lists_the_report_fields_in_order() {
    // Given what went wrong
    let details = details("boom");

    // When the report is built
    let report = build_report(&details, &Person::default());

    // Then the lines follow the phone's order
    let expected = format!(
        "Musica error report\n\nError: boom\nTime: 2026-12-08T09:30:00Z\nApp version: {VERSION}\n\
         OS: macOS 27.3 aarch64\n\nStack:\n0: musica_desktop::main"
    );
    assert_eq!(report, expected);
}

#[test]
fn keeps_logins_out_of_the_report() {
    // Given an error naming a server and a password
    let details = details("https://music.example.com/rest failed, password=hunter2");

    // When the report is built
    let report = build_report(&details, &Person::default());

    // Then neither is in it
    assert!(report.contains("Error: [redacted] failed, password=[redacted]"));
}

#[test]
fn fills_in_a_new_issue_with_the_report() {
    // Given a short report
    let report = "line one\nline & two";

    // When the issue address is built
    let address = issue_address(report);

    // Then the words are encoded into it
    assert!(address.starts_with(ISSUE_PAGE));
    assert!(address.ends_with("&body=line%20one%0Aline%20%26%20two"));
}

#[test]
fn shortens_a_report_too_long_for_an_address() {
    // Given a very long report
    let report = "é".repeat(5000);

    // When the issue address is built
    let address = issue_address(&report);

    // Then it fits and says so
    assert!(address.len() <= LONGEST_ISSUE_ADDRESS);
    assert!(address.ends_with(&percent_encode(SHORTENED.as_bytes())));
}

#[test]
fn offers_the_report_of_the_run_before() {
    // Given a report left behind
    let mut bench = Bench::new();
    write_report(&bench, "it broke");

    // When the app starts
    bench.state.load_crash_report();
    bench.settle();

    // Then it is offered
    assert_eq!(bench.state.crash_report.found.as_deref(), Some("it broke"));
}

#[test]
fn does_not_offer_a_dismissed_report_again() {
    // Given an offered report
    let mut bench = Bench::new();
    write_report(&bench, "it broke");

    // When the listener closes it and starts the app again
    bench.state.dismiss_crash_report();
    let mut bench = bench.relaunch();
    bench.state.load_crash_report();
    bench.settle();

    // Then there is nothing to offer
    assert_eq!(bench.state.crash_report.found, None);
}
