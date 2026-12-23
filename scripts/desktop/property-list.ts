type PropertyValue =
  | string
  | boolean
  | readonly PropertyValue[]
  | { readonly [key: string]: PropertyValue };

export const APPLICATION_ID = 'np.com.psbaral.musica.desktop';
/** Keep in step with desktop/.cargo/config.toml. */
const OLDEST_MACOS = '14.0';
const FIRST_MACOS_WITH_ACTIVITIES = '27.3';

function escapeText(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

function element(value: PropertyValue): string {
  if (typeof value === 'string') {
    return `<string>${escapeText(value)}</string>`;
  }
  if (typeof value === 'boolean') {
    return value ? '<true/>' : '<false/>';
  }
  if (Array.isArray(value)) {
    return `<array>${value.map(element).join('')}</array>`;
  }
  const entries = Object.entries(value).map(
    ([key, item]) => `<key>${escapeText(key)}</key>${element(item)}`,
  );
  return `<dict>${entries.join('')}</dict>`;
}

function propertyList(value: PropertyValue): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">${element(value)}</plist>
`;
}

function versions(version: string): Record<string, string> {
  return { CFBundleShortVersionString: version, CFBundleVersion: version };
}

/** What macOS has to know about the app. */
export function appPropertyList(version: string): string {
  return propertyList({
    ...versions(version),
    CFBundleDevelopmentRegion: 'en',
    CFBundleDocumentTypes: [
      {
        CFBundleTypeName: 'Audio',
        CFBundleTypeRole: 'Viewer',
        LSHandlerRank: 'Alternate',
        LSItemContentTypes: ['public.audio'],
      },
      {
        CFBundleTypeName: 'Folder',
        CFBundleTypeRole: 'Viewer',
        LSHandlerRank: 'None',
        LSItemContentTypes: ['public.folder'],
      },
    ],
    CFBundleExecutable: 'musica-desktop',
    CFBundleIconFile: 'Musica',
    CFBundleIdentifier: APPLICATION_ID,
    CFBundleName: 'Musica',
    CFBundlePackageType: 'APPL',
    // Apple does not document this one. Without it macOS keeps what decoding pictures took, some
    // 40 MB, for as long as music plays. An allocator that ignores it still works.
    LSEnvironment: { MallocSpaceEfficient: '1' },
    LSApplicationCategoryType: 'public.app-category.music',
    LSMinimumSystemVersion: OLDEST_MACOS,
    NSHighResolutionCapable: true,
    NSLocalNetworkUsageDescription: 'Musica plays music from your server at home.',
    NSSupportsLiveActivities: true,
  });
}

/** The extension that draws the Live Activity. */
export function widgetPropertyList(version: string): string {
  return propertyList({
    ...versions(version),
    CFBundleExecutable: 'MusicaWidgets',
    CFBundleIdentifier: `${APPLICATION_ID}.widgets`,
    CFBundleName: 'MusicaWidgets',
    CFBundlePackageType: 'XPC!',
    LSMinimumSystemVersion: FIRST_MACOS_WITH_ACTIVITIES,
    NSExtension: { NSExtensionPointIdentifier: 'com.apple.widgetkit-extension' },
  });
}
