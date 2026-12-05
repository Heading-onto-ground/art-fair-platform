
const NOAS = "https://noasart.kr";
const EMAIL = "mailto:contactnoaslab@gmail.com";
const INSTAGRAM = "https://www.instagram.com/noas_no_art_special/";
const THREADS = "https://www.threads.net/@noas_no_art_special";

export default function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="site-footer-inner rob-shell">
        <p>
          Operated by <a href={NOAS}>noasart.kr</a>
        </p>
        <p>
          Contact · <a href={EMAIL}>contactnoaslab@gmail.com</a>
        </p>
        <p>
          <a href="/privacy">Privacy</a>
          {" · "}
          <a href="/terms">Terms</a>
          {" · "}
          <a href="/data-deletion">Data deletion</a>
        </p>
        <p>
          <a href={INSTAGRAM}>Instagram</a>
          {" / "}
          <a href={THREADS}>Threads</a>
          {" · @noas_no_art_special"}
        </p>
      </div>
    </footer>
  );
}
