/** The computers a release is built for, by the name in its archive. */
export const PLATFORMS = ['macos-arm64', 'macos-x86_64', 'linux-x86_64', 'linux-arm64'] as const;
export type Platform = (typeof PLATFORMS)[number];

const RELEASES = 'https://github.com/codila125/musica-app/releases/download';

export type Release = {
  readonly version: string;
  /** SHA-256 of each archive. */
  readonly checksums: Readonly<Record<Platform, string>>;
};

export function archiveName(version: string, platform: Platform): string {
  return `musica-desktop-${version}-${platform}.tar.gz`;
}

function source({ version, checksums }: Release, platform: Platform): string {
  const url = `${RELEASES}/desktop-v${version}/${archiveName(version, platform)}`;
  return `      url "${url}"\n      sha256 "${checksums[platform]}"`;
}

/** The Homebrew formula of a release, for Formula/musica-desktop.rb in the tap. */
export function formula(release: Release): string {
  return `class MusicaDesktop < Formula
  desc "Music player for Jellyfin, Navidrome and the music on your computer"
  homepage "https://github.com/codila125/musica-app"
  version "${release.version}"
  license "MIT"

  on_macos do
    on_arm do
${source(release, 'macos-arm64')}
    end
    on_intel do
${source(release, 'macos-x86_64')}
    end
    depends_on macos: :sonoma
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
