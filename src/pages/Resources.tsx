import { useState } from 'react';
import { BookOpen, Shield, Award, FileText, ExternalLink, Search, PlayCircle } from 'lucide-react';
import { Card, CardContent, CardHeader } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { motion } from 'framer-motion';
import { usePageTitle } from '../hooks/usePageTitle';


const RESOURCES = [
  {
    id: 1,
    title: 'Volunteer Ethics & Guidelines',
    category: 'Guidelines',
    type: 'PDF Guide',
    duration: '10 min read',
    icon: Shield,
    description: 'Essential principles for ethical volunteering and maintaining professional boundaries.',
    url: 'https://www.ivolunteer.in/volunteer-guidelines',
  },
  {
    id: 2,
    title: 'Effective Mentoring Techniques',
    category: 'Training',
    type: 'Video Course',
    duration: '45 min',
    icon: PlayCircle,
    description: 'Learn how to be an impactful mentor for students and young adults.',
    url: 'https://www.khanacademy.org/college-careers-more/career-content/serve-your-community',
  },
  {
    id: 3,
    title: 'Safety First: Field Work Protocols',
    category: 'Safety',
    type: 'Checklist',
    duration: '5 min read',
    icon: FileText,
    description: 'Standard safety protocols for volunteers working in the field.',
    url: 'https://www.redcross.org/volunteer/volunteer-opportunities/disaster-action-team.html',
  },
  {
    id: 4,
    title: 'Community Engagement 101',
    category: 'Training',
    type: 'Article',
    duration: '15 min read',
    icon: BookOpen,
    description: 'Best practices for engaging with diverse communities respectfully.',
    url: 'https://ctb.ku.edu/en/table-of-contents/assessment/promoting-community-health/community-engagement/main',
  },
  {
    id: 5,
    title: 'Success Story: Project Shiksha',
    category: 'Stories',
    type: 'Case Study',
    duration: '8 min read',
    icon: Award,
    description: 'How 50 volunteers transformed a local school in 3 months.',
    url: 'https://paryavaranmitra.in/',
  },
  {
    id: 6,
    title: 'Fundraising Toolkit',
    category: 'Resources',
    type: 'Template Pack',
    duration: 'Download',
    icon: FileText,
    description: 'Templates and guides for organizing successful fundraising events.',
    url: 'https://www.giveindia.org/',
  },
];

const CATEGORIES = ['All', 'Training', 'Guidelines', 'Safety', 'Stories', 'Resources'];

const CATEGORY_STYLES: Record<string, string> = {
  Training: 'bg-blue-900/30 text-blue-400',
  Safety: 'bg-red-900/30 text-red-400',
  Stories: 'bg-amber-900/30 text-amber-400',
};
const DEFAULT_CATEGORY_STYLE = 'bg-slate-800 text-slate-400';

export function Resources() {
  usePageTitle('Resources');
  const [activeCategory, setActiveCategory] = useState('All');
  const [searchTerm, setSearchTerm] = useState('');

  const filteredResources = RESOURCES.filter((resource) => {
    const matchesCategory = activeCategory === 'All' || resource.category === activeCategory;
    const matchesSearch =
      resource.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      resource.description.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  return (
    <div className="max-w-6xl mx-auto space-y-8 py-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-3xl font-bold text-white">Volunteer Resources</h1>
          <p className="text-slate-300">
            Guides, training, and tools to help you make a bigger impact
          </p>
        </div>

        <div className="relative w-full md:w-72">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
          <input
            type="text"
            placeholder="Search resources..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 rounded-lg border border-slate-600 bg-slate-800 text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
      </div>

      {/* Category filter pills */}
      <div className="flex overflow-x-auto pb-2 gap-2 no-scrollbar">
        {CATEGORIES.map((category) => (
          <button
            key={category}
            onClick={() => setActiveCategory(category)}
            className={`px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap transition-colors ${
              activeCategory === category
                ? 'bg-blue-600 text-black'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700 border border-slate-700'
            }`}
          >
            {category}
          </button>
        ))}
      </div>

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredResources.map((resource, index) => (
          <motion.div
            key={resource.id}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.05 }}
          >
            <Card hover className="h-full flex flex-col">
              <CardHeader className="pb-3">
                <div className="flex justify-between items-start mb-2">
                  <div className={`p-2 rounded-lg ${CATEGORY_STYLES[resource.category] ?? DEFAULT_CATEGORY_STYLE}`}>
                    <resource.icon size={20} />
                  </div>
                  <Badge variant="default" size="sm">{resource.type}</Badge>
                </div>
                <h3 className="font-bold text-lg text-white line-clamp-2">
                  {resource.title}
                </h3>
              </CardHeader>
              <CardContent className="flex-1 flex flex-col justify-between">
                <p className="text-sm text-slate-400 mb-4">
                  {resource.description}
                </p>
                <div className="flex items-center justify-between pt-4 border-t border-slate-800">
                  <span className="text-xs font-medium text-slate-500">
                    {resource.duration}
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-blue-400 hover:text-blue-300 px-0 py-2 h-auto font-medium"
                    onClick={() => window.open(resource.url, '_blank')}
                  >
                    View Resource <ExternalLink size={14} className="ml-1" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        ))}
      </div>

      {filteredResources.length === 0 && (
        <div className="text-center py-12">
          <p className="text-slate-400">No resources found matching your criteria.</p>
          <Button
            variant="ghost"
            onClick={() => { setActiveCategory('All'); setSearchTerm(''); }}
            className="mt-2"
          >
            Clear filters
          </Button>
        </div>
      )}
    </div>
  );
}
