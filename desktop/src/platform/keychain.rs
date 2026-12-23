//! Secrets, kept in the Keychain on macOS and the Secret Service on Linux.

use std::fmt;

use rune::credentials::{CredentialError, Credentials};

use super::paths::APPLICATION_ID;

/// Why a secret could not be read or changed. Never carries the secret.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum SecretError {
    /// The store is locked, or the listener said no.
    Denied,
    /// This computer has no store to keep secrets in.
    Unavailable,
    Failed,
}

impl fmt::Display for SecretError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(match self {
            Self::Denied => "access to the keychain was denied",
            Self::Unavailable => "this computer has no keychain Musica can use",
            Self::Failed => "the keychain did not work",
        })
    }
}

impl std::error::Error for SecretError {}

impl From<CredentialError> for SecretError {
    fn from(error: CredentialError) -> Self {
        match error {
            CredentialError::Denied => Self::Denied,
            CredentialError::Unsupported => Self::Unavailable,
            _ => Self::Failed,
        }
    }
}

/// Text kept by name. Every call blocks and may show a system prompt.
pub trait SecretStore: fmt::Debug + Send + Sync {
    fn read(&self, key: &str) -> Result<Option<String>, SecretError>;
    fn write(&self, key: &str, value: &str) -> Result<(), SecretError>;
    fn delete(&self, key: &str) -> Result<(), SecretError>;
}

#[derive(Debug)]
pub struct Keychain {
    store: Credentials,
}

impl Keychain {
    pub fn system() -> Self {
        Self {
            store: Credentials::system(),
        }
    }

    /// A store of its own that is forgotten with it.
    #[cfg(test)]
    pub fn memory() -> Self {
        Self {
            store: Credentials::memory(),
        }
    }
}

impl SecretStore for Keychain {
    fn read(&self, key: &str) -> Result<Option<String>, SecretError> {
        let found = self.store.read_account(APPLICATION_ID, key)?;
        found
            .map(|credential| String::from_utf8(credential.secret().to_vec()))
            .transpose()
            .map_err(|error| {
                log::warn!("a keychain entry is not text: {}", error.utf8_error());
                SecretError::Failed
            })
    }

    fn write(&self, key: &str, value: &str) -> Result<(), SecretError> {
        self.store
            .write_account(APPLICATION_ID, key, value.as_bytes())?;
        Ok(())
    }

    fn delete(&self, key: &str) -> Result<(), SecretError> {
        self.store.delete_account(APPLICATION_ID, key)?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_back_what_was_written() {
        // Given an empty store
        let secrets = Keychain::memory();

        // When two values are written under different names
        secrets.write("first", "one").expect("written");
        secrets.write("second", "two").expect("written");

        // Then each name keeps its own value
        assert_eq!(secrets.read("first"), Ok(Some("one".to_owned())));
        assert_eq!(secrets.read("second"), Ok(Some("two".to_owned())));
    }

    #[test]
    fn forgets_a_deleted_value() {
        // Given a stored value
        let secrets = Keychain::memory();
        secrets.write("first", "one").expect("written");

        // When it is deleted
        secrets.delete("first").expect("deleted");

        // Then nothing is found
        assert_eq!(secrets.read("first"), Ok(None));
    }
}
