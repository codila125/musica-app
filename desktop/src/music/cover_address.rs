//! The sizes a server is asked for a cover in.

/// Pixels a side: enough for a cover that fills the window.
pub const LARGEST_COVER: u32 = 960;
const SIZE_PARAMETERS: [&str; 3] = ["size", "fillWidth", "fillHeight"];

/// Asks the server for a cover of a size; addresses that name no size stay as they are.
pub fn sized_address(address: &str, size: u32) -> String {
    let Some((path, query)) = address.split_once('?') else {
        return address.to_owned();
    };
    let parameters: Vec<String> = query
        .split('&')
        .map(|parameter| match parameter.split_once('=') {
            Some((name, _)) if SIZE_PARAMETERS.contains(&name) => format!("{name}={size}"),
            _ => parameter.to_owned(),
        })
        .collect();
    format!("{path}?{}", parameters.join("&"))
}
