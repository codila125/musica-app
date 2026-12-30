import { archiveUrl, DESCRIPTION, HOMEPAGE, OLDEST_MACOS, type Release } from './formula';
import { APPLICATION_ID } from './property-list';

/** The Homebrew cask of a release, for Casks/musica-app.rb in the tap. */
export function cask({ version, checksums }: Release): string {
  return `cask "musica-app" do
  arch arm: "arm64", intel: "x86_64"

  version "${version}"
  sha256 arm:   "${checksums['macos-arm64']}",
         intel: "${checksums['macos-x86_64']}"

  url "${archiveUrl('#{version}', 'macos-#{arch}')}"
  name "Musica"
  desc "${DESCRIPTION}"
  homepage "${HOMEPAGE}"

  livecheck do
    url :url
    regex(/^desktop-v(\\d+(?:\\.\\d+)+)$/i)
  end

  depends_on macos: ${OLDEST_MACOS}

  app "musica-desktop/Musica.app"

  uninstall quit: "${APPLICATION_ID}"

  zap trash: [
    "~/Library/Application Support/${APPLICATION_ID}",
    "~/Library/Caches/${APPLICATION_ID}",
    "~/Library/Preferences/${APPLICATION_ID}.plist",
  ]

  caveats <<~TEXT
    Musica is not signed with a paid Apple account, so macOS may block it the first time.
    Open it once, then choose Open Anyway in System Settings > Privacy & Security.
  TEXT
end
`;
}
