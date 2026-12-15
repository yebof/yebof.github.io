require 'date'
require_relative 'corresponding_authors'

class PaperList
  include CorrespondingAuthors

  VENUES = { article: :journal, inproceedings: :booktitle }.freeze
  PREPRINT = %r{arxiv|ssrn|techrxiv|biorxiv|medrxiv|preprints?|10\.48550/}i
  PUBLICATION_LINK = %r{\Ahttps?://(?:
    doi\.org/10\.|www\.usenix\.org/conference/[^/]+/presentation/|
    proceedings\.neurips\.cc/paper|aclanthology\.org/|dl\.acm\.org/doi/|
    ieeexplore\.ieee\.org/(abstract/)?document/
  )}ix

  def initialize(settings, scholar, today)
    @settings = settings
    @owner = corresponding_author_key('first' => scholar['first_name'].first, 'last' => scholar['last_name'].first)
    @today = today
  end

  def rows(bibliography)
    papers = bibliography.entries.values.map { |entry| paper(entry) }.compact
    papers.sort_by { |p| [p['year'], p['month'] || 13, p['key']] }
  end

  private

  def month_of(entry)
    text = entry[:month].to_s.strip
    return @settings.fetch('months', {})[entry.key] if text.empty?
    return text.to_i if (1..12).cover?(text.to_i)

    Date::ABBR_MONTHNAMES.index(text[0, 3].capitalize)
  end

  def published?(entry, venue)
    return false if venue.empty? || "#{venue} #{entry[:abbr]}".match?(PREPRINT)
    return false if "#{entry[:title]} #{venue} #{entry[:abbr]} #{entry[:note]} #{entry[:type]}".match?(/\bposters?\b/i)
    return false if "#{entry[:status]} #{entry[:note]}".match?(/\b(accepted|forthcoming|to appear|in press|under review|submitted)\b/i)

    # A conference date or a preprint alone does not establish publication.
    doi = entry[:doi].to_s
    return true if doi.start_with?('10.') && !doi.match?(PREPRINT)

    return true if %i[html url].any? { |field| entry[field].to_s.match?(PUBLICATION_LINK) && !entry[field].to_s.match?(PREPRINT) }
    return true if %i[pages volume].any? { |field| !entry[field].to_s.strip.empty? }

    entry[:status].to_s.downcase == 'published'
  end

  def paper(entry)
    return unless VENUES.key?(entry.type)

    venue = entry[VENUES.fetch(entry.type)].to_s.strip
    return unless published?(entry, venue)

    year = entry[:year].to_s.to_i
    month = month_of(entry)
    return unless year.positive? && Date.new(year, month || 1) <= @today

    abbr = entry[:abbr].to_s.sub(/\s+(?:20)?\d{2}(?:\s+BestPaper)?\z/i, '')
    ranks = @settings.fetch('ranks').fetch(entry.type.to_s)
    rank = ranks.find { |_, names| names.include?(abbr) }&.first
    rank = 'B' if abbr == 'FSE' && venue.match?(/Fast Software Encryption/i)
    rank = nil if venue.match?(/\bworkshops?\b/i)
    authors = entry.author.to_a.map do |author|
      name = { 'first' => author.first.to_s, 'last' => author.last.to_s }
      { 'name' => name.values.join(' ').strip, 'owner' => corresponding_author_key(name) == @owner }
    end
    co_first = corresponding_author_keys(entry[:equal_contribution]).include?(@owner)
    corresponding = corresponding_author_keys(entry[:corresponding]).include?(@owner)
    link = [entry[:html], entry[:url]].map(&:to_s).find { |url| url.match?(%r{\Ahttps?://}) && !url.match?(PREPRINT) }
    link ||= "https://doi.org/#{entry[:doi]}" if entry[:doi] && !entry[:doi].to_s.match?(PREPRINT)
    {
      'key' => entry.key, 'year' => year, 'month' => month,
      'date' => [Date::ABBR_MONTHNAMES[month || 0], year].compact.join(' '),
      'title' => entry[:title].to_s.delete('{}').gsub('\&', '&').strip, 'link' => link,
      'venue' => venue.gsub('\&', '&'), 'abbr' => abbr.empty? ? venue : abbr, 'rank' => rank,
      'authors' => authors, 'first' => co_first || authors.first&.fetch('owner'),
      'co_first' => co_first, 'corresponding' => corresponding
    }
  end
end

module PaperListFilter
  def published_papers(settings)
    site = @context.registers[:site]
    scholar = site.config.fetch('scholar')
    path = File.join(site.source, scholar.fetch('source'), scholar.fetch('bibliography'))
    PaperList.new(settings, scholar, site.time.to_date).rows(BibTeX.open(path))
  end
end

Liquid::Template.register_filter(PaperListFilter)
