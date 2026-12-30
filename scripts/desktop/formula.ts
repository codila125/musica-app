/** The computers a release is built for, by the name in its archive. */
export const PLATFORMS = ['macos-arm64', 'macos-x86_64', 'linux-x86_64', 'linux-arm64'] as const;
export type Platform = (typeof PLATFORMS)[number];

export const HOMEPAGE = 'https://github.com/codila125/musica-app';
export const DESCRIPTION = 'Music player for Jellyfin, Navidrome and the music on your computer';
/** The oldest macOS that Musica runs on, by Homebrew's name for it. */
export const OLDEST_MACOS = ':sonoma';

export type Release = {
  readonly version: string;
  /** SHA-256 of each archive. */
  readonly checksums: Readonly<Record<Platform, string>>;
};

/** Homebrew fills in the chip of the Mac when it reads a cask. */
type AnyMac = 'macos-#{arch}';

export function archiveName(version: string, platform: Platform | AnyMac): string {
  return `musica-desktop-${version}-${platform}.tar.gz`;
}

export function archiveUrl(version: string, platform: Platform | AnyMac): string {
  return `${HOMEPAGE}/releases/download/desktop-v${version}/${archiveName(version, platform)}`;
}

function source({ version, checksums }: Release, platform: Platform): string {
  return `      url "${archiveUrl(version, platform)}"\n      sha256 "${checksums[platform]}"`;
}

/** The Homebrew formula of a release, for Formula/musica-desktop.rb in the tap. */
export function formula(release: Release): string {
  return `class MusicaDesktop < Formula
  desc "${DESCRIPTION}"
  homepage "${HOMEPAGE}"
  version "${release.version}"
  license "MIT"

  on_macos do
    on_arm do
${source(release, 'macos-arm64')}
    end
    on_intel do
${source(release, 'macos-x86_64')}
    end
    depends_on macos: ${OLDEST_MACOS}
  end

  on_linux do
    on_arm do
${source(release, 'linux-arm64')}
    end
    on_intel do
${source(release, 'linux-x86_64')}
    end
    depends_on "alsa-lib"
    depends_on "dbus"
    depends_on "vulkan-loader"
  end

  def install
    if OS.mac?
      prefix.install "Musica.app"
      (bin/"musica-desktop").write <<~SH
        #!/bin/sh
        exec /usr/bin/open -a "#{opt_prefix}/Musica.app" "$@"
      SH
    else
      libexec.install "bin/musica-desktop"
      libraries = %w[alsa-lib dbus vulkan-loader].map { |name| Formula[name].opt_lib }.join(":")
      # The program looks for these libraries only where the system keeps its own. APPIMAGE is where
      # Rune reads the address to start at login: this one stays the same after an upgrade.
      (bin/"musica-desktop").write <<~SH
        #!/bin/sh
        export LD_LIBRARY_PATH="\${LD_LIBRARY_PATH:+$LD_LIBRARY_PATH:}#{libraries}"
        export APPIMAGE="#{opt_bin}/musica-desktop"
        exec "#{opt_libexec}/musica-desktop" "$@"
      SH
      share.install Dir["share/*"]
    end
  end

  def caveats
    on_macos do
      <<~TEXT
        Start Musica with \`musica-desktop\`. To see it in Applications and Spotlight:
          ln -sfn "#{opt_prefix}/Musica.app" /Applications/Musica.app
      TEXT
    end
  end

  test do
    program = bin/"musica-desktop"
    program = prefix/"Musica.app/Contents/MacOS/musica-desktop" if OS.mac?
    assert_match version.to_s, shell_output("#{program} --version")
  end
end
`;
}
