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

  def initialize(settings, scholar, today, venues)
    @settings = settings
    @venues = venues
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
    # A historical sort hint must not follow a paper into a different issue year.
    return @settings.dig('sort_months', entry[:year].to_s.to_i, entry.key) if text.empty?
    return text.to_i if (1..12).cover?(text.to_i)

    Date::ABBR_MONTHNAMES.index(text[0, 3].capitalize)
  end

  # Book titles sometimes already include the venue code or a proceedings subtitle.
  def venue_name(venue, abbr)
    name = venue.gsub('\&', '&')
    return name if abbr.empty?

    code = Regexp.escape(abbr)
    name.sub(/\s+\(#{code}(?: \d{2,4})?\)/i, '')
        .sub(/\A#{code} \d{4} - /i, '')
        .sub(/\A\d{4} #{code}: /i, '')
        .sub(/ \(USENIX Security \d{2}\)\z/, '')
        .sub(/, Proceedings, Part [IVX]+\z/, '')
        .sub(/ \(Volume \d+: Long Papers\)\z/, '')
  end

  def eligible?(entry, venue, year, month)
    return false if venue.empty? || "#{venue} #{entry[:abbr]}".match?(PREPRINT)
    return false if "#{entry[:title]} #{venue} #{entry[:abbr]} #{entry[:note]} #{entry[:type]}".match?(/\bposters?\b/i)
    status = entry[:status].to_s.strip.downcase
    return false if status.match?(/\b(under review|submitted|withdrawn|rejected|preprint|draft)\b/)

    # An accepted paper can have a future conference year and no DOI yet.
    return true if status.match?(/\A(accepted|forthcoming|to appear|in press|published)\z/)
    note = entry[:note].to_s
    return false if note.match?(/\b(under review|submitted|withdrawn|rejected)\b/i)
    return true if note.match?(/\A\s*(accepted|forthcoming|to appear|in press)\b/i)

    # An online publication can already have a DOI for a future issue.
    doi = entry[:doi].to_s
    return true if doi.start_with?('10.') && !doi.match?(PREPRINT)

    return true if %i[html url].any? { |field| entry[field].to_s.match?(PUBLICATION_LINK) && !entry[field].to_s.match?(PREPRINT) }
    return false if Date.new(year, month || 1) > @today

    %i[pages volume].any? { |field| !entry[field].to_s.strip.empty? }
  end

  def paper(entry)
    return unless VENUES.key?(entry.type)

    venue = entry[VENUES.fetch(entry.type)].to_s.strip
    year = entry[:year].to_s.to_i
    month = month_of(entry)
    return unless year.positive? && eligible?(entry, venue, year, month)

    venue_key = entry[:abbr].to_s.strip
    abbr = venue_key.sub(/\s+(?:20)?\d{2}(?:\s+BestPaper)?\z/i, '')
    ei = @settings.dig('ei', entry.key) if entry.type == :inproceedings
    if ei
      ei_match = 'Series only' if ei['issn']
      ei_match = 'Proceedings' if ei['isbn']
    end
    ranks = @settings.fetch('ranks').fetch(entry.type.to_s)
    rank = ranks.find { |_, names| names.include?(abbr) }&.first
    core = []
    if entry.type == :article
      journal = @settings.dig('journals', abbr)
      core = [@settings.dig('core_journals', abbr)].compact
    elsif abbr == 'FSE' && venue.match?(/Fast Software Encryption/i)
      rank = 'B'
      core = [{ 'rank' => 'B', 'id' => 1475 }]
    # The CCF directory uses IWQoS's original "Workshop" name for the main event.
    elsif venue.match?(/\bworkshops?\b/i) && !(abbr == 'IWQoS' && venue.match?(/International Workshop on Quality of Service/i))
      rank = nil
    elsif @venues.dig(venue_key, 'joint')
      # Keep the source conference on each badge. Filter labels deduplicate ranks.
      core = @venues[venue_key]['joint'].uniq.map do |code|
        rating = @settings.dig('core', code)
        rating.merge('member' => code) if rating
      end.compact
    else
      core = [@settings.dig('core', abbr)].compact
    end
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
      'title' => entry[:title].to_s.delete('{}').gsub('\&', '&').strip, 'link' => link,
      'venue' => venue_name(venue, abbr), 'venue_key' => venue_key, 'abbr' => abbr, 'rank' => rank,
      'kind' => entry.type == :article ? 'Journal' : 'Conference',
      'core' => core, 'journal' => journal, 'ei' => ei, 'ei_match' => ei_match,
      'authors' => authors, 'first' => co_first || authors.first&.fetch('owner'),
      'co_first' => co_first, 'corresponding' => corresponding
    }
  end
end

module PaperListFilter
  FILTER_ORDER = {
    'CORE' => ['A*', 'A', 'B', 'C', 'Australasian B'],
    'WoS' => %w[SCIE ESCI]
  }.freeze

  # The group order, option counts and row tags all use the same metadata.
  def venue_labels(paper)
    {
      'Type' => paper['kind'],
      'Year' => paper['year'],
      'CORE' => Array(paper['core']).map { |rating| rating['rank'] },
      'CAS' => paper.dig('journal', 'cas'),
      'JCR' => paper.dig('journal', 'jcr'),
      'WoS' => paper.dig('journal', 'index'),
      'EI' => paper['ei_match']
    }.transform_values { |value| Array(value).compact.uniq }
  end

  def venue_tags(paper)
    venue_labels(paper).flat_map do |name, labels|
      labels.map { |value| "#{name}-#{value.to_s.tr(' ', '-')}" }
    end.join(' ')
  end

  def venue_filters(papers)
    groups = {}
    papers.each do |paper|
      venue_labels(paper).each do |name, labels|
        (groups[name] ||= []).concat(labels)
      end
    end
    groups.map do |name, values|
      counts = values.group_by(&:itself).transform_values(&:size)
      preferred = FILTER_ORDER.fetch(name, [])
      order = (preferred & counts.keys) + (counts.keys - preferred).sort
      order.reverse! if name == 'Year'
      { 'name' => name, 'options' => order.map { |value| [value, counts[value]] } }
    end.reject { |group| group['options'].empty? }
  end

  def listed_papers(settings, venues)
    site = @context.registers[:site]
    scholar = site.config.fetch('scholar')
    path = File.join(site.source, scholar.fetch('source'), scholar.fetch('bibliography'))
    page = @context.registers[:page]
    site.regenerator.add_dependency(site.in_source_dir(page['path']), path) if page && page['path']
    PaperList.new(settings, scholar, site.time.to_date, venues).rows(BibTeX.open(path))
  end
end

Liquid::Template.register_filter(PaperListFilter)
