//! Compiles the Swift half where Apple's tools know Live Activities on the Mac, and says so to the
//! Rust half with `cfg(has_live_activities)`. Anywhere else the crate does nothing.

use std::env;
use std::path::PathBuf;
use std::process::Command;

/// The first macOS whose apps can show Live Activities.
const FIRST_SDK: (u32, u32) = (27, 3);
const OLDEST_MACOS: &str = "14.0";
const SOURCES: [&str; 2] = ["swift/SongActivity.swift", "swift/Bridge.swift"];

fn output_of(program: &str, arguments: &[&str]) -> Option<String> {
    let output = Command::new(program).args(arguments).output().ok()?;
    let text = String::from_utf8(output.stdout).ok()?;
    output.status.success().then(|| text.trim().to_owned())
}

fn has_activities(version: &str) -> bool {
    let mut parts = version.split('.').map(|part| part.parse().unwrap_or(0));
    let major = parts.next().unwrap_or(0);
    (major, parts.next().unwrap_or(0)) >= FIRST_SDK
}

fn compile() -> Option<()> {
    let sdk = output_of("xcrun", &["--sdk", "macosx", "--show-sdk-path"])?;
    let version = output_of("xcrun", &["--sdk", "macosx", "--show-sdk-version"])?;
    if !has_activities(&version) {
        return None;
    }
    let architecture = match env::var("CARGO_CFG_TARGET_ARCH").ok()?.as_str() {
        "aarch64" => "arm64",
        _ => "x86_64",
    };
    let folder = PathBuf::from(env::var_os("OUT_DIR")?);
    let library = folder.join("libmusica_live_activity_swift.a");
    let status = Command::new("xcrun")
        .args([
            "swiftc",
            "-O",
            "-emit-library",
            "-static",
            "-parse-as-library",
        ])
        .args(["-swift-version", "6", "-module-name", "MusicaLiveActivity"])
        .args(["-sdk", &sdk, "-target"])
        .arg(format!("{architecture}-apple-macosx{OLDEST_MACOS}"))
        .args(SOURCES)
        .arg("-o")
        .arg(&library)
        .status()
        .ok()?;
    if !status.success() {
        println!("cargo::warning=the Live Activity did not compile, so this build has none");
        return None;
    }
    println!("cargo::rustc-link-search=native={}", folder.display());
    println!("cargo::rustc-link-search=native={sdk}/usr/lib/swift");
    println!("cargo::rustc-link-lib=static=musica_live_activity_swift");
    Some(())
}

fn main() {
    println!("cargo::rustc-check-cfg=cfg(has_live_activities)");
    println!("cargo::rerun-if-changed=build.rs");
    println!("cargo::rerun-if-changed=swift");
    let is_mac = env::var("CARGO_CFG_TARGET_OS").is_ok_and(|system| system == "macos");
    if is_mac && compile().is_some() {
        println!("cargo::rustc-cfg=has_live_activities");
    }
}
