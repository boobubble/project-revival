import { BrandLogo } from "@/components/branding/brand-logo";
import { ThemeIcon } from "@/components/theme/theme-provider";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Heart,
  HeartHandshake,
  MessageCircle,
  Rss,
  Users,
  Trophy,
  PenLine,
  Compass,
  ShieldCheck,
  Sparkles,
  Menu,
  X,
  Send,
  Hash,
  Star,
  TrendingUp,
  Target,
  Gamepad2,
  Quote,
  Check,
} from "lucide-react";
import type { SocialSection } from "@/lib/social/contracts";
import { AuthModal, type AuthView } from "./auth-modal";

function SocialLink({
  section,
  children,
  className,
}: {
  section: SocialSection;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Link to="/social/$section" params={{ section }} search={{}} className={className}>
      {children}
    </Link>
  );
}
const modules = [
  {
    icon: MessageCircle,
    title: "Online Chatrooms",
    copy: "Public rooms. Real conversations. Your kind of people.",
    section: null,
    tone: "cyan",
  },
  {
    icon: Rss,
    title: "Social Feed",
    copy: "Share a thought, react to a post, and keep in touch.",
    section: "feed",
    tone: "violet",
  },
  {
    icon: Users,
    title: "Find Friends",
    copy: "Discover people and build meaningful connections.",
    section: "find-friends",
    tone: "rose",
  },
  {
    icon: Trophy,
    title: "Competitions",
    copy: "Creative challenges and community recognition.",
    section: "competitions",
    tone: "amber",
  },
  {
    icon: PenLine,
    title: "Poetry & Shayari",
    copy: "A little verse. A lot of feeling. Share your words.",
    section: "poetry",
    tone: "cyan",
  },
  {
    icon: Target,
    title: "XP & Activity",
    copy: "Explore your recorded XP and community activity.",
    section: "wallet",
    tone: "violet",
  },
] as const;
const nav = [
  ["chatrooms", "Chatrooms"],
  ["feed", "Feed"],
  ["communities", "Communities"],
  ["competitions", "Competitions"],
  ["poetry", "Poetry"],
] as const;

export function YaarzoLanding() {
  const [menu, setMenu] = useState(false);
  const [auth, setAuth] = useState<AuthView | null>(null);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const elements = root.current?.querySelectorAll<HTMLElement>(".lp-reveal");
    if (
      !elements ||
      !window.IntersectionObserver ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries)
          if (entry.isIntersecting) {
            entry.target.classList.add("lp-visible");
            observer.unobserve(entry.target);
          }
      },
      { threshold: 0.08 },
    );
    for (const element of elements) observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return (
    <div className="yaarzo-landing" ref={root}>
      <a className="lp-skip" href="#main">
        Skip to content
      </a>
      <div className="lp-particles" aria-hidden="true">
        {Array.from({ length: 12 }, (_, i) => (
          <i
            key={i}
            style={{
              left: `${(i * 29 + 7) % 100}%`,
              top: `${(i * 17 + 9) % 100}%`,
              animationDelay: `${i % 4}s`,
            }}
          />
        ))}
      </div>
      <header className="lp-nav">
        <div className="lp-nav-inner">
          <Link to="/" className="lp-logo" aria-label="Yaarzo home">
            <BrandLogo priority />
          </Link>
          <nav className="lp-desktop-links" aria-label="Main navigation">
            {nav.map(([id, title]) => (
              <a key={id} href={`#${id}`}>
                {title}
              </a>
            ))}
          </nav>
          <div className="lp-nav-actions">
            <ThemeIcon />
            <button
              type="button"
              className="lp-button lp-ghost lp-signin"
              onClick={() => setAuth("login")}
            >
              Login
            </button>
            <button type="button" className="lp-button lp-primary" onClick={() => setAuth("login")}>
              Join Yaarzo <ArrowRight size={14} />
            </button>
            <button
              className="lp-menu"
              aria-label={menu ? "Close menu" : "Open menu"}
              aria-expanded={menu}
              aria-controls="landing-menu"
              onClick={() => setMenu(!menu)}
            >
              {menu ? <X /> : <Menu />}
            </button>
          </div>
        </div>
        {menu && (
          <nav id="landing-menu" className="lp-mobile-links" aria-label="Mobile navigation">
            {nav.map(([id, title]) => (
              <a key={id} href={`#${id}`} onClick={() => setMenu(false)}>
                {title}
              </a>
            ))}
          </nav>
        )}
      </header>
      <main id="main">
        <section className="lp-hero" id="home">
          <div className="lp-hero-grid lp-container">
            <div>
              <div className="lp-badge">
                <span /> Yaarzo Community
              </div>
              <h1>
                Free Online Chatrooms,
                <br />
                Make Friends & <em>Join Communities</em>
              </h1>
              <p className="lp-description">
                Your next great friendship starts with a hello. Chat, share your stories, and find
                your people in an Indian community that feels like home.
              </p>
              <div className="lp-chips">
                <span>
                  <MessageCircle size={12} />
                  Chatrooms
                </span>
                <span>
                  <Rss size={12} />
                  Social Feed
                </span>
                <span>
                  <Users size={12} />
                  Communities
                </span>
                <span>
                  <PenLine size={12} />
                  Poetry
                </span>
                <span>
                  <Heart size={12} />
                  Confessions
                </span>
              </div>
              <div className="lp-actions">
                <button
                  type="button"
                  className="lp-button lp-primary lp-large"
                  onClick={() => setAuth("login")}
                >
                  <MessageCircle size={17} />
                  Join Yaarzo
                  <ArrowRight size={16} />
                </button>
                <a href="#chatrooms" className="lp-button lp-ghost lp-large">
                  Explore Yaarzo
                </a>
              </div>
              <div className="lp-hero-note">
                <div className="lp-avatar-stack" aria-hidden="true">
                  <span>Y</span>
                  <span>A</span>
                  <span>A</span>
                  <span>R</span>
                  <span>
                    <Heart size={13} />
                  </span>
                </div>
                <p>
                  A space for <strong>conversations, creativity & connection.</strong>
                </p>
              </div>
            </div>
            <ChatPreview />
          </div>
        </section>
        <div className="lp-trust">
          <div className="lp-container">
            <span>
              <ShieldCheck />
              Moderation & safety tools
            </span>
            <span>
              <MessageCircle />
              Guest-friendly chatrooms
            </span>
            <span>
              <Heart />
              Free to join
            </span>
            <span>
              <Users />
              Made for connection
            </span>
          </div>
        </div>
        <div className="lp-container lp-module-nav" aria-label="Explore features">
          <a href="#chatrooms" className="lp-selected">
            <MessageCircle size={14} />
            Chatrooms
          </a>
          <a href="#feed">Feed</a>
          <a href="#communities">Communities</a>
          <a href="#competitions">Competitions</a>
          <a href="#poetry">Poetry</a>
          <SocialLink section="confessions">Confessions</SocialLink>
        </div>
        <section className="lp-section lp-container" id="chatrooms">
          <div className="lp-card-grid">
            {modules.map(({ icon: Icon, title, copy, section, tone }) => (
              <article key={title} className={`lp-card lp-reveal lp-tone-${tone}`}>
                <span className="lp-icon">
                  <Icon size={22} />
                </span>
                <h3>{title}</h3>
                <p>{copy}</p>
                {section ? (
                  <SocialLink section={section} className="lp-card-link">
                    Explore <ArrowRight size={13} />
                  </SocialLink>
                ) : (
                  <Link to="/chatroom" search={{}} className="lp-card-link">
                    Join a room <ArrowRight size={13} />
                  </Link>
                )}
              </article>
            ))}
          </div>
          <div className="lp-intro lp-reveal">
            <span className="lp-eyebrow">
              <MessageCircle />A hello goes a long way
            </span>
            <h2>
              Meet New People Through
              <br />
              <em>Online Chatrooms</em>
            </h2>
            <p>
              From a quick hello to a late-night conversation, there’s room for you here. Browse
              public chatrooms, join as a guest, or sign in to keep your friendships going.
            </p>
            <Link to="/chatroom" search={{}} className="lp-button lp-ghost">
              Browse chatrooms <ArrowRight size={15} />
            </Link>
          </div>
        </section>
        <section className="lp-section lp-alternate" id="feed">
          <div className="lp-container lp-split lp-reveal">
            <div>
              <span className="lp-eyebrow">
                <Rss />
                Beyond the conversation
              </span>
              <h2>
                More Than Just
                <br />
                <em>a Chat Room.</em>
              </h2>
              <p>
                Share the small moments and the big ideas. Your social feed brings posts, poetry and
                conversations together, with reactions and comments that keep you connected.
              </p>
              <SocialLink section="feed" className="lp-button lp-primary">
                Explore Social Feed <ArrowRight size={15} />
              </SocialLink>
            </div>
            <div className="lp-feed-preview lp-panel">
              <div className="lp-preview-label">Illustrative feed preview · not live activity</div>
              <div className="lp-person">
                <span className="lp-avatar">Y</span>
                <div>
                  <strong>Your community</strong>
                  <small>A place to share your thoughts</small>
                </div>
                <Sparkles size={17} />
              </div>
              <p>Some days, all it takes is a good conversation and people who get you. ✨</p>
              <div className="lp-feed-art">
                <HeartHandshake size={42} />
                <strong>
                  Find your people.
                  <br />
                  Be yourself.
                </strong>
              </div>
              <div className="lp-feed-reactions">
                <span>
                  <Heart size={16} />
                  Reactions
                </span>
                <span>
                  <MessageCircle size={16} />
                  Conversations
                </span>
              </div>
            </div>
          </div>
        </section>
        <section className="lp-section lp-container" id="communities">
          <SectionHeading
            icon={<Compass />}
            label="Discover"
            title={
              <>
                Find Communities That
                <br />
                <em>Match Your Interests</em>
              </>
            }
            copy="Music, poetry, study, sport or a little everyday conversation. Find a space that speaks your language."
          />
          <div className="lp-three-grid">
            <article className="lp-panel lp-reveal">
              <h3>
                <Hash />
                Your kind of conversation
              </h3>
              {[
                "Music & melodies",
                "Study & ideas",
                "Poetry & stories",
                "Everyday conversations",
              ].map((name, i) => (
                <div className="lp-list-item" key={name}>
                  <span className={`lp-icon lp-tone-${i % 2 ? "violet" : "rose"}`}>
                    <Hash size={18} />
                  </span>
                  <div>
                    <strong>{name}</strong>
                    <small>Interest inspiration · explore available rooms</small>
                  </div>
                </div>
              ))}
              <Link to="/chatroom" search={{}} className="lp-card-link">
                Discover chatrooms <ArrowRight size={14} />
              </Link>
            </article>
            <article className="lp-panel lp-reveal">
              <h3>
                <Users />
                Spaces to belong
              </h3>
              <p>
                Explore member-created communities, read their stories and join conversations around
                shared interests.
              </p>
              <div className="lp-interest-cloud">
                {["Music", "Books", "Creativity", "Friendship", "Culture", "Study", "Shayari"].map(
                  (t) => (
                    <span key={t}>{t}</span>
                  ),
                )}
              </div>
              <SocialLink section="communities" className="lp-card-link">
                Explore communities <ArrowRight size={14} />
              </SocialLink>
            </article>
            <article className="lp-panel lp-reveal">
              <h3>
                <TrendingUp />
                Community activity
              </h3>
              <p>
                Discover trending posts and see what people are sharing. Actual posts and activity
                appear in the signed-in experience.
              </p>
              <div className="lp-feature-callout">
                <Sparkles />
                <strong>
                  Fresh perspectives.
                  <br />
                  New connections.
                </strong>
              </div>
              <SocialLink section="trending" className="lp-card-link">
                Explore trending <ArrowRight size={14} />
              </SocialLink>
            </article>
          </div>
        </section>
        <section className="lp-section lp-alternate" id="competitions">
          <div className="lp-container">
            <SectionHeading
              icon={<Trophy />}
              label="Create. Participate. Connect."
              title={
                <>
                  A Little Challenge.
                  <br />
                  <em>A Lot of Community.</em>
                </>
              }
              copy="Discover creative competitions and explore member recognition through the existing Yaarzo experience."
            />
            <div className="lp-three-grid">
              <article className="lp-panel lp-reveal lp-tone-amber">
                <span className="lp-icon">
                  <Trophy />
                </span>
                <h3>Community competitions</h3>
                <p>
                  Explore available challenges, submit a text or poetry entry, and support fellow
                  creators.
                </p>
                <SocialLink section="competitions" className="lp-card-link">
                  View competitions <ArrowRight size={14} />
                </SocialLink>
              </article>
              <article className="lp-panel lp-reveal lp-tone-violet">
                <span className="lp-icon">
                  <Star />
                </span>
                <h3>Members & leaderboards</h3>
                <p>
                  Discover recorded XP and member rankings. Weekly standings are available inside
                  the competition hub; no sample scores here.
                </p>
                <SocialLink section="leaderboard" className="lp-card-link">
                  View leaderboard <ArrowRight size={14} />
                </SocialLink>
              </article>
              <article className="lp-panel lp-reveal lp-tone-cyan">
                <span className="lp-icon">
                  <Gamepad2 />
                </span>
                <h3>Snake & Ladder</h3>
                <p>
                  A separate game experience planned for games.yaarzo.com. Not available from this
                  app yet.
                </p>
                <span className="lp-status">Coming soon · separate installation</span>
                <p className="lp-small">
                  Additional missions and rewards remain unavailable until supported.
                </p>
              </article>
            </div>
          </div>
        </section>
        <section className="lp-section lp-container" id="poetry">
          <div className="lp-split lp-reveal">
            <div>
              <span className="lp-eyebrow">
                <PenLine />
                Words that bring us together
              </span>
              <h2>
                Thodi Poetry.
                <br />
                Thodi <em>Shayari.</em>
                <br />A Whole Lot of Heart.
              </h2>
              <p>
                A verse for a feeling. A story worth sharing. Discover the poetry community and give
                your words a place to belong.
              </p>
              <SocialLink section="poetry" className="lp-button lp-primary">
                Explore Poetry & Shayari <ArrowRight size={15} />
              </SocialLink>
            </div>
            <div className="lp-poem lp-panel">
              <Quote size={32} />
              <blockquote>
                Some friendships begin
                <br />
                with a simple hello.
                <br />
                <em>
                  Some stories stay
                  <br />
                  long after we go.
                </em>
              </blockquote>
              <span>Illustrative verse · Yaarzo design preview</span>
              <div>
                <PenLine size={16} />
                Your words. Your community.
              </div>
            </div>
          </div>
        </section>
        <section className="lp-section lp-alternate" id="community">
          <div className="lp-container">
            <SectionHeading
              icon={<HeartHandshake />}
              label="Better together"
              title={
                <>
                  Community Jo
                  <br />
                  <em>Saath Mein Badhti Hai</em>
                </>
              }
              copy="There’s no counter for a great conversation. Just more ways to connect, express yourself, and find your people."
            />
            <div className="lp-growth-grid">
              {[
                [MessageCircle, "Connect", "Start a conversation"],
                [Users, "Belong", "Find a shared interest"],
                [PenLine, "Create", "Share something meaningful"],
                [Heart, "Grow", "Build real friendships"],
              ].map(([Icon, title, copy]) => {
                const I = Icon as typeof Heart;
                return (
                  <div key={String(title)} className="lp-reveal">
                    <I />
                    <h3>{String(title)}</h3>
                    <p>{String(copy)}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
        <section className="lp-section lp-container" id="reviews">
          <SectionHeading
            icon={<Quote />}
            label="The community voice"
            title={
              <>
                Every Yaar Has
                <br />
                <em>a Story to Tell</em>
              </>
            }
            copy="Member testimonials will appear here when verified feedback is available. Until then, here’s what Yaarzo is built for."
          />
          <div className="lp-three-grid">
            {[
              [
                "Conversation",
                "A friendly place to say hello and discover people beyond your everyday circle.",
              ],
              [
                "Creativity",
                "Room for poems, personal stories, and thoughts that deserve to be shared.",
              ],
              ["Connection", "Shared interests that can turn strangers into familiar faces."],
            ].map(([title, copy]) => (
              <article className="lp-panel lp-reveal" key={title}>
                <Quote className="lp-quote-icon" />
                <h3>{title}</h3>
                <p>{copy}</p>
                <span className="lp-small">Our community vision · not a member testimonial</span>
              </article>
            ))}
          </div>
        </section>
        <section className="lp-section lp-alternate" id="explore">
          <div className="lp-container">
            <SectionHeading
              icon={<Compass />}
              label="Your next chapter"
              title={
                <>
                  Start <em>Exploring</em> Yaarzo
                </>
              }
              copy="A conversation, a community, a poem. Choose where your journey begins."
            />
            <div className="lp-explore-grid">
              {modules.map(({ icon: Icon, title, section, tone }) => (
                <div className={`lp-panel lp-tone-${tone}`} key={title}>
                  <Icon size={22} />
                  {section ? (
                    <SocialLink section={section}>
                      {title}
                      <ArrowRight size={15} />
                    </SocialLink>
                  ) : (
                    <Link to="/chatroom" search={{}}>
                      {title}
                      <ArrowRight size={15} />
                    </Link>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>
        <section className="lp-section lp-container" id="join">
          <div className="lp-dual-cta">
            <div className="lp-join-card lp-reveal">
              <Sparkles />
              <h2>Ready to Find Your Yaars?</h2>
              <p>Start as a guest, or create a free account for more ways to connect.</p>
              <button
                type="button"
                className="lp-button lp-primary"
                onClick={() => setAuth("register")}
              >
                Create Free Account <ArrowRight size={16} />
              </button>
            </div>
            <div className="lp-panel lp-reveal">
              <Users />
              <h2>
                Good Conversations
                <br />
                Are Better Together.
              </h2>
              <p>Find friends, explore shared interests and make space for new connections.</p>
              <SocialLink section="find-friends" className="lp-button lp-ghost">
                Find Friends <ArrowRight size={16} />
              </SocialLink>
            </div>
          </div>
        </section>
      </main>
      <footer className="lp-footer">
        <div className="lp-container lp-footer-grid">
          <div>
            <Link to="/" className="lp-logo">
              <BrandLogo />
            </Link>
            <p>
              Free online chatrooms, social discovery,
              <br />
              and community — built around you.
            </p>
            <span className="lp-footer-love">
              Made with <Heart size={13} /> in India
            </span>
          </div>
          <div>
            <h3>Explore</h3>
            <Link to="/chatroom" search={{}}>
              Chatrooms
            </Link>
            <SocialLink section="feed">Social Feed</SocialLink>
            <SocialLink section="communities">Communities</SocialLink>
            <SocialLink section="poetry">Poetry & Shayari</SocialLink>
          </div>
          <div>
            <h3>Community</h3>
            <SocialLink section="competitions">Competitions</SocialLink>
            <SocialLink section="leaderboard">Leaderboard</SocialLink>
            <SocialLink section="find-friends">Find Friends</SocialLink>
            <SocialLink section="confessions">Confessions</SocialLink>
          </div>
          <div>
            <h3>Information</h3>
            <a href="#community">About Yaarzo</a>
            <span>Privacy policy · not published</span>
            <span>Terms of service · not published</span>
            <span>Contact details · coming soon</span>
          </div>
        </div>
        <div className="lp-container lp-footer-bottom">
          <span>© 2026 Yaarzo. All rights reserved.</span>
          <span>Conversations. Creativity. Connection.</span>
        </div>
      </footer>
      <AuthModal view={auth} onViewChange={setAuth} />
    </div>
  );
}
function SectionHeading({
  icon,
  label,
  title,
  copy,
}: {
  icon: ReactNode;
  label: string;
  title: ReactNode;
  copy: string;
}) {
  return (
    <div className="lp-section-heading lp-reveal">
      <span className="lp-eyebrow">
        {icon}
        {label}
      </span>
      <h2>{title}</h2>
      <p>{copy}</p>
    </div>
  );
}
function ChatPreview() {
  return (
    <div className="lp-mockup-wrap">
      <div className="lp-mockup">
        <div className="lp-mockup-bar">
          <div className="lp-window-dots">
            <i />
            <i />
            <i />
          </div>
          <span>Yaarzo Chat</span>
          <span className="lp-preview-tag">Illustrative preview</span>
        </div>
        <div className="lp-mockup-body">
          <aside>
            <strong>YOUR SPACE</strong>
            {[
              [Compass, "Home"],
              [MessageCircle, "Chatrooms"],
              [Rss, "Feed"],
              [Users, "Members"],
              [Heart, "Friends"],
            ].map(([Icon, text]) => {
              const I = Icon as typeof Heart;
              return (
                <div key={String(text)} className={text === "Chatrooms" ? "lp-mock-active" : ""}>
                  <I size={13} />
                  {String(text)}
                </div>
              );
            })}
            <div className="lp-mock-bottom">
              <span className="lp-avatar">Y</span>Your profile
            </div>
          </aside>
          <div className="lp-mock-chat">
            <div className="lp-mock-heading">
              <Hash size={17} />
              <strong>Global Lobby</strong>
              <small>Sample conversation</small>
            </div>
            <div className="lp-messages">
              <div className="lp-message">
                <span className="lp-avatar lp-tone-rose">A</span>
                <div>
                  <small>Sample member</small>
                  <p>Hey everyone! 👋</p>
                </div>
              </div>
              <div className="lp-message">
                <span className="lp-avatar lp-tone-violet">R</span>
                <div>
                  <small>Sample member</small>
                  <p>Anyone else here for good conversations?</p>
                </div>
              </div>
              <div className="lp-message lp-message-me">
                <p>Found my kind of people ✨</p>
              </div>
              <div className="lp-message">
                <span className="lp-avatar lp-tone-cyan">S</span>
                <div>
                  <small>Sample member</small>
                  <p>Welcome to the community! 💜</p>
                </div>
              </div>
            </div>
            <div className="lp-mock-composer">
              <span>Say hello to your yaars…</span>
              <span>
                <Send size={14} />
              </span>
            </div>
          </div>
        </div>
      </div>
      <div className="lp-floating">
        <span className="lp-icon lp-tone-violet">
          <HeartHandshake size={19} />
        </span>
        <div>
          <strong>Real connections start here</strong>
          <small>Your next hello could be a friendship.</small>
        </div>
        <Check size={16} />
      </div>
    </div>
  );
}
