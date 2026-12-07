CREATE TABLE IF NOT EXISTS site_analytics_daily_aggregates (
  day date NOT NULL,
  country_code varchar(2) NOT NULL DEFAULT 'ZZ',
  page_key varchar(32) NOT NULL,
  metric_type varchar(16) NOT NULL,
  feature_key varchar(40) NOT NULL DEFAULT '',
  event_count integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS site_analytics_daily_aggregates_key_idx
  ON site_analytics_daily_aggregates (day, country_code, page_key, metric_type, feature_key);

CREATE INDEX IF NOT EXISTS site_analytics_daily_aggregates_day_idx
  ON site_analytics_daily_aggregates (day);
