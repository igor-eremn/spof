import type { Problem, Question } from "../session/types";
import general from "./general-incidents.json";
import adClickAggregator from "./ad-click-aggregator.json";
import agentTestHarness from "./agent-test-harness.json";
import aiChat from "./ai-chat.json";
import chatMessaging from "./chat-messaging.json";
import collaborativeEditor from "./collaborative-editor.json";
import distributedCache from "./distributed-cache.json";
import fileSync from "./file-sync.json";
import jobScheduler from "./job-scheduler.json";
import localBusinessSearch from "./local-business-search.json";
import metricsMonitoring from "./metrics-monitoring.json";
import newsFeed from "./news-feed.json";
import notificationSystem from "./notification-system.json";
import onlineJudge from "./online-judge.json";
import paymentSystem from "./payment-system.json";
import postSearch from "./post-search.json";
import privateDocumentAssistant from "./private-document-assistant.json";
import rateLimiter from "./rate-limiter.json";
import rideHailing from "./ride-hailing.json";
import searchAutocomplete from "./search-autocomplete.json";
import ticketBooking from "./ticket-booking.json";
import topKVideos from "./top-k-videos.json";
import urlShortener from "./url-shortener.json";
import videoStreaming from "./video-streaming.json";
import webCrawler from "./web-crawler.json";

// The casts are safe because tests/problems.test.ts checks every file before each build.
export const problems = [
  urlShortener,
  aiChat,
  distributedCache,
  localBusinessSearch,
  newsFeed,
  notificationSystem,
  onlineJudge,
  rateLimiter,
  searchAutocomplete,
  agentTestHarness,
  ticketBooking,
  webCrawler,
  adClickAggregator,
  chatMessaging,
  collaborativeEditor,
  fileSync,
  jobScheduler,
  metricsMonitoring,
  paymentSystem,
  privateDocumentAssistant,
  rideHailing,
  postSearch,
  topKVideos,
  videoStreaming,
] as Problem[];
export const generalIncidents: Question[] = general;

export const findProblem = (id: string) => problems.find((p) => p.id === id);

export const findQuestion = (problem: Problem, id: string): Question | undefined =>
  [...problem.twists, ...problem.deepDives, ...problem.deepDives.flatMap((d) => d.followUps), ...problem.incidents, ...generalIncidents].find(
    (q) => q.id === id,
  );
