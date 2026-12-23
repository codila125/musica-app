//! Randomness from the system, for logins and device ids.

use std::fs::File;
use std::io::{self, Read};

/// Both macOS and Linux serve their random generator here.
const RANDOM_DEVICE: &str = "/dev/urandom";

pub fn bytes<const N: usize>() -> io::Result<[u8; N]> {
    let mut bytes = [0; N];
    File::open(RANDOM_DEVICE)?.read_exact(&mut bytes)?;
    Ok(bytes)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn gives_different_bytes_each_time() {
        // Given the system's generator

        // When it is asked twice
        let (first, second) = (bytes::<16>().unwrap(), bytes::<16>().unwrap());

        // Then the answers differ
        assert_ne!(first, second);
    }
}
