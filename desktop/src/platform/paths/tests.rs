use super::*;

#[test]
fn keeps_mac_files_in_the_library_folders() {
    // Given a home folder on macOS
    let home = Path::new("/home/sam");

    // When the folders are worked out
    let paths = Paths::for_home(home, Layout::MacOs, |_| None);

    // Then they are the Library ones, under the application id
    let support = home
        .join("Library/Application Support")
        .join(APPLICATION_ID);
    assert_eq!((paths.config, paths.data), (support.clone(), support));
    assert_eq!(
        paths.cache,
        home.join("Library/Caches").join(APPLICATION_ID)
    );
}

#[test]
fn follows_absolute_xdg_variables_and_ignores_relative_ones() {
    // Given one absolute and one relative XDG variable
    let variable = |name: &str| match name {
        "XDG_DATA_HOME" => Some(OsString::from("/data")),
        "XDG_CACHE_HOME" => Some(OsString::from("cache")),
        _ => None,
    };

    // When the folders are worked out
    let paths = Paths::for_home(Path::new("/home/sam"), Layout::Xdg, variable);

    // Then only the absolute one is used
    assert_eq!(paths.data, Path::new("/data").join(APPLICATION_ID));
    assert_eq!(
        paths.cache,
        Path::new("/home/sam/.cache").join(APPLICATION_ID)
    );
    assert_eq!(
        paths.config,
        Path::new("/home/sam/.config").join(APPLICATION_ID)
    );
}

#[test]
fn turns_a_path_into_an_address_and_back() {
    // Given a path with characters an address cannot hold
    let path = Path::new("/music/Sigur Rós/100% #1?.flac");

    // When it becomes an address and is read back
    let uri = file_uri(path);

    // Then the address is encoded and names the same file
    assert!(uri.starts_with("file:///music/Sigur%20R%C3%B3s/100%25%20%231%3F"));
    assert_eq!(file_path(&uri).as_deref(), Some(path));
}

#[test]
fn replaces_a_file_without_leaving_a_temporary_one() {
    // Given a file that already exists
    let folder = TestFolder::new();
    let file = folder.path().join("nested/value.json");
    write_json(&file, &1).expect("written");

    // When it is written again
    write_json(&file, &2).expect("written");

    // Then only the new content is there
    assert_eq!(fs::read_to_string(&file).expect("readable"), "2");
    assert_eq!(
        fs::read_dir(folder.path().join("nested"))
            .expect("listed")
            .count(),
        1
    );
}

#[test]
fn keeps_a_damaged_file_aside() {
    // Given a file that is not JSON
    let folder = TestFolder::new();
    let file = folder.path().join("value.json");
    fs::write(&file, "{oops").expect("written");

    // When it is read
    let stored: Stored<u32> = read_json(&file).expect("readable");

    // Then it is reported and its content survives under another name
    assert_eq!(stored, Stored::Damaged);
    let kept = fs::read_dir(folder.path())
        .expect("listed")
        .next()
        .expect("one file")
        .expect("readable");
    assert!(!file.exists());
    assert_eq!(fs::read_to_string(kept.path()).expect("readable"), "{oops");
}
