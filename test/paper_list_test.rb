require 'minitest/autorun'
require 'yaml'
require_relative '../_plugins/paper_list'

class PaperListTest < Minitest::Test
  ROOT = File.expand_path('..', __dir__)
  SETTINGS = YAML.load_file(File.join(ROOT, '_data/paper_list.yml'))
  VENUES = YAML.load_file(File.join(ROOT, '_data/venues.yml'))
  SCHOLAR = { 'first_name' => ['Yebo'], 'last_name' => ['Feng'] }.freeze

  def setup
    @list = PaperList.new(SETTINGS, SCHOLAR, Date.new(2026, 12, 15), VENUES)
  end

  def article(key, fields = '')
    "@article{#{key}, author={Feng, Yebo}, title={Test}, abbr={TDSC}, " \
      "journal={IEEE Transactions on Dependable and Secure Computing}, year={2026}, #{fields}}"
  end

  def test_acceptance_then_online_publication
    assert_empty @list.rows(BibTeX.parse(article('new')))
    assert_empty @list.rows(BibTeX.parse(article('new', 'doi={10.48550/arXiv.1234.56789}')))
    assert_empty @list.rows(BibTeX.parse(article('new', 'status={submitted}, doi={10.1234/test}')))
    assert_empty @list.rows(BibTeX.parse(article('new', 'status={accepted}, type={poster}')))
    %w[status={accepted} status={accepted},doi={10.1234/test} doi={10.1234/test}].each do |fields|
      rows = @list.rows(BibTeX.parse(article('new', fields)))
      assert_equal ['new'], rows.map { |paper| paper['key'] }
      assert_equal 'A', rows.first['rank']
    end
  end

  def test_date_order_with_ties_and_missing_months
    bib = BibTeX.parse([article('unknown', 'volume={3}'), article('fall', 'pages={1-5}, month={October}'),
                        article('beta', 'pages={6-8}, month={2}'), article('alpha', 'volume={1}, month=feb')].join("\n"))
    assert_equal %w[alpha beta fall unknown], @list.rows(bib).map { |paper| paper['key'] }
  end

  def test_issue_date_moves_a_paper_to_its_new_year_and_position
    settings = SETTINGS.merge('sort_months' => { 2026 => { 'moving' => 5 } })
    list = PaperList.new(settings, SCHOLAR, Date.new(2026, 12, 15), VENUES)
    filters = Object.new.extend(PaperListFilter)
    other = article('other', 'month={July}, volume={3}')
    rows_for = lambda do |year, fields|
      moving = article('moving', fields).sub('year={2026}', "year={#{year}}")
      list.rows(BibTeX.parse([moving, other].join("\n")))
    end

    accepted = rows_for.call(2026, 'status={accepted}')
    assert_equal %w[moving other], accepted.map { |r| r['key'] }
    assert_equal 5, accepted.first['month']
    issued = rows_for.call(2026, 'doi={10.1234/test}, month={October}')
    assert_equal %w[other moving], issued.map { |r| r['key'] }
    assert_equal 10, issued.last['month']

    online = rows_for.call(2028, 'doi={10.1234/test}')
    assert_equal %w[other moving], online.map { |r| r['key'] }
    assert_nil online.last['month']
    assert_equal ['Year-2028'], filters.venue_tags(online.last).split.grep(/^Year-/)
    assert_equal [[2028, 1], [2026, 1]], filters.venue_filters(online).find { |g| g['name'] == 'Year' }['options']
  end

  def test_visible_venue_names_in_the_list
    rows = @list.rows(BibTeX.open(File.join(ROOT, '_bibliography/papers.bib')))
    source = File.read(File.join(ROOT, '_pages/paperlist.html'))
    template = Liquid::Template.parse(source.match(%r{<div class="paper-venue-cell">.*?</li>}m)[0])
    site = { 'data' => { 'paper_list' => SETTINGS } }
    labels = rows.map do |paper|
      html = template.render!('paper' => paper, 'event' => VENUES[paper['venue_key']], 'journal' => paper['journal'], 'site' => site)
      names, _, badges = html.partition('<div class="paper-ranks">')
      text = names.gsub(/<[^>]+>/, '').split.join(' ')
      if paper['kind'] == 'Journal'
        paper['core'].each do |rating|
          assert_includes badges, ">CORE #{rating['rank']}</a>"
          assert_includes badges, "https://portal.core.edu.au/jnl-ranks/#{rating['id']}/"
        end
      end
      if paper['key'] == 'feng2026rulesteward'
        assert_includes text, 'NSS-SocialSec 2026 · Joint conference'
        assert_includes text, 'Network and System Security (NSS)'
        assert_includes text, 'Social Networks and Big Data (SocialSec)'
        assert_includes html, 'https://nsclab.org/nss2026/'
        assert_includes badges, 'https://portal.core.edu.au/conf-ranks/1146/'
        assert_includes badges, '>CORE B (NSS)</a>'
        assert_equal 1, badges.scan('data-rating="CORE-B"').size
      end
      assert_includes text, paper['abbr']
      text
    end
    assert_includes labels, 'Cybersecurity (CYSE)'
    assert_includes labels, 'Network and Distributed System Security Symposium (NDSS)'
    assert_includes labels, 'IEEE Transactions on Dependable and Secure Computing (TDSC)'
    assert_includes labels, 'IEEE Potentials'
    refute labels.any? { |text| text.match?(/\(([^)]+)\) \(\1\)/) }
  end

  def test_site_bibliography
    bib = BibTeX.open(File.join(ROOT, '_bibliography/papers.bib'))
    rows = @list.rows(bib)
    papers = rows.map { |paper| [paper['key'], paper] }.to_h
    assert_equal rows.size, papers.size
    %w[feng2020crypto feng2020pam feng2018botflowmon feng2023fine].each do |key|
      refute papers.key?(key)
    end
    refute rows.any? { |paper| paper['abbr'] =~ /arxiv|ssrn/i }
    assert papers.fetch('qiao2025ccs')['co_first']
    assert papers.fetch('qiao2025ccs')['first']
    refute papers.fetch('qiao2025ccs')['corresponding']
    assert papers.fetch('rao2026pdce')['corresponding']
    %w[jia2026seeing xie2027vam wang2026flowcontrast].each do |key|
      assert_equal 'A', papers.fetch(key)['rank']
    end
    assert papers.fetch('feng2026rulesteward')['first']
    assert papers.fetch('wang2026unlocking')['corresponding']
    assert_equal 'B', papers.fetch('guo2025icws')['rank']
    assert_equal 'A', papers.fetch('wu2026cuttingfuse')['rank']
    assert_nil papers.fetch('li2025icdcsw')['rank']
    assert_empty papers.fetch('li2025icdcsw')['core']
    assert_equal 'Proceedings', papers.fetch('li2025icdcsw')['ei_match']
    assert_equal 'Proceedings', papers.fetch('feng2022osnfp')['ei_match']
    assert_equal 'Series only', papers.fetch('li2024logparser')['ei_match']
    assert_nil papers.fetch('jia2026seeing')['ei_match']
    assert_nil papers.fetch('liang2026synerfuzz')['ei_match']
    assert_equal 'Proceedings', papers.fetch('sun2025ase')['ei_match']
    assert_empty SETTINGS.fetch('ei').keys - papers.keys
    assert_equal [{ 'rank' => 'B', 'id' => 1146, 'member' => 'NSS' }], papers.fetch('feng2026rulesteward')['core']
    assert_equal 'A*', papers.fetch('wu2026cuttingfuse').dig('core', 0, 'rank')
    assert_equal 'Australasian B', papers.fetch('li2026acisp').dig('core', 0, 'rank')
    assert_equal 'A*', papers.fetch('sun2025eliminatingbackdoors').dig('core', 0, 'rank')
    assert_equal 'ESCI', papers.fetch('wu2026cybersecurity').dig('journal', 'index')
    assert_equal 3, papers.fetch('wu2026cybersecurity').dig('journal', 'cas')
    assert_equal %w[Q1 Q2], papers.fetch('shi2026decentralized').dig('journal', 'jcr')
    assert_equal [{ 'rank' => 'A*', 'id' => 411 }], papers.fetch('rao2026pdce')['core']
    assert_equal [{ 'rank' => 'B', 'id' => 445 }], papers.fetch('shi2026decentralized')['core']
    assert_empty papers.fetch('wu2026cybersecurity')['core']
    assert_equal 'Journal', papers.fetch('feng2022ubri')['kind']
    assert_equal 'Conference', papers.fetch('feng2026rulesteward')['kind']
    refute rows.any? { |paper| paper['kind'] == 'Journal' && paper['ei_match'] }
  end

  def test_joint_conference_takes_the_union_of_core_grades_once_per_paper
    venues = { 'Joint 26' => { 'joint' => %w[NSS IWQoS RAID Unranked] } }
    bib = BibTeX.parse(<<~BIB)
      @inproceedings{joint, author={Feng, Yebo}, title={Test}, abbr={Joint 26},
        booktitle={Joint conference}, year={2026}, status={accepted}}
    BIB
    rows = PaperList.new(SETTINGS, SCHOLAR, Date.new(2026, 12, 15), venues).rows(bib)
    filters = Object.new.extend(PaperListFilter)
    assert_equal 1, rows.size
    assert_equal %w[Type-Conference Year-2026 CORE-B CORE-A], filters.venue_tags(rows.first).split
    assert_equal [['A', 1], ['B', 1]], filters.venue_filters(rows).find { |g| g['name'] == 'CORE' }['options']
  end

  def test_conference_sources_and_wos_order
    rows = [
      { 'kind' => 'Journal', 'year' => 2025, 'journal' => { 'index' => 'ESCI' } },
      { 'kind' => 'Journal', 'core' => [{ 'rank' => 'A' }], 'journal' => { 'index' => 'SCIE', 'cas' => 2, 'jcr' => %w[Q1 Q2] } },
      { 'year' => 2021, 'ei_match' => 'Series only' },
      { 'kind' => 'Conference', 'year' => 2027, 'ei_match' => 'Proceedings', 'core' => [{ 'rank' => 'A' }] },
      { 'year' => 2025, 'ei_match' => 'Proceedings' }
    ]
    groups = Object.new.extend(PaperListFilter).venue_filters(rows)
    options = groups.map { |g| [g['name'], g['options']] }.to_h
    assert_equal %w[Type Year CORE CAS JCR WoS EI], options.keys
    assert_equal [[2027, 1], [2025, 2], [2021, 1]], options['Year']
    assert_equal [['A', 2]], options['CORE']
    assert_equal [['SCIE', 1], ['ESCI', 1]], options['WoS']
    assert_equal [['Proceedings', 2], ['Series only', 1]], options['EI']
  end

  def test_every_venue_button_matches_exactly_the_rows_in_its_count
    rows = @list.rows(BibTeX.open(File.join(ROOT, '_bibliography/papers.bib')))
    filters = Object.new.extend(PaperListFilter)
    tags = rows.flat_map { |paper| filters.venue_tags(paper).split }
    counts = tags.group_by(&:itself).transform_values(&:size)
    filters.venue_filters(rows).each do |group|
      group['options'].each do |value, count|
        assert_equal count, counts.delete("#{group['name']}-#{value.to_s.tr(' ', '-')}")
      end
    end
    assert_empty counts
  end

  def test_iwqos_original_title_and_satellite_workshops
    bib = BibTeX.parse(<<~BIB)
      @inproceedings{main, author={Feng, Yebo}, title={Main}, abbr={IWQoS 19},
        booktitle={IEEE/ACM International Workshop on Quality of Service}, year={2019}, pages={1-9}}
      @inproceedings{satellite, author={Feng, Yebo}, title={Satellite}, abbr={IWQoS 19},
        booktitle={IWQoS Workshops}, year={2019}, pages={1-9}}
    BIB
    main, satellite = @list.rows(bib)
    assert_equal 'B', main['rank']
    assert_equal 'B', main.dig('core', 0, 'rank')
    assert_nil satellite['rank']
    assert_empty satellite['core']
  end

  def test_ranking_counts_overlap_only_across_distinct_quartiles
    rows = [
      { 'journal' => { 'index' => 'SCIE', 'cas' => 2, 'jcr' => %w[Q1 Q1 Q2] } },
      { 'core' => [{ 'rank' => 'A*' }] },
      {}
    ]
    groups = Object.new.extend(PaperListFilter).venue_filters(rows)
    counts = groups.map { |group| [group['name'], group['options'].to_h] }.to_h
    assert_equal({ 'Q1' => 1, 'Q2' => 1 }, counts['JCR'])
    assert_equal({ 'A*' => 1 }, counts['CORE'])
    assert_equal({ 'SCIE' => 1 }, counts['WoS'])
    assert_equal({ 2 => 1 }, counts['CAS'])
  end
end
