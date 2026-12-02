require 'minitest/autorun'
require 'liquid'

class AnalyticsTemplateTest < Minitest::Test
  def render_tag(enabled:, id:, environment:)
    Liquid::Template.parse(File.read('_includes/scripts/analytics.html')).render!(
      'site' => { 'enable_google_analytics' => enabled, 'google_analytics' => id,
                  'google_analytics_hosts' => %w[yebof.github.io fengyebo.com www.fengyebo.com] },
      'jekyll' => { 'environment' => environment }
    )
  end

  def test_only_production_with_enabled_nonempty_id_renders
    # String fixtures are rendered only; no JavaScript executes or transmits data.
    refute_includes render_tag(enabled: false, id: 'G-UNITTEST', environment: 'production'), 'analytics.js'
    refute_includes render_tag(enabled: true, id: 'G-UNITTEST', environment: 'development'), 'analytics.js'
    [nil, '', '  '].each do |id|
      refute_includes render_tag(enabled: true, id: id, environment: 'production'), 'analytics.js'
    end
    output = render_tag(enabled: true, id: 'G-UNITTEST', environment: 'production')
    assert_equal 1, output.scan('analytics.js').length
    assert_includes output, 'data-allowed-hosts="yebof.github.io,fengyebo.com,www.fengyebo.com"'
  end
end
