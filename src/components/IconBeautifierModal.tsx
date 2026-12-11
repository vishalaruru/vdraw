import React, { useState, useMemo, useEffect } from 'react';
import {
  Sparkles,
  CheckCircle2,
  X,
  Layers,
  ShieldCheck,
  Search,
  CheckSquare,
  Square,
  ArrowRight,
  Globe,
  Loader2,
  RefreshCw,
  Edit3,
  RotateCcw,
  Check,
} from 'lucide-react';
import {
  IconMatchItem,
  ALL_AVAILABLE_ICONS,
  AvailableIconOption,
} from '../services/iconBeautifier';

interface IconBeautifierModalProps {
  isOpen: boolean;
  matches: IconMatchItem[];
  onClose: () => void;
  onApply: (selectedIds: string[], customMatches: IconMatchItem[]) => void;
  onSearchWeb?: () => Promise<void>;
  isSearchingWeb?: boolean;
  onRefresh?: (includeMapped?: boolean) => Promise<void>;
  isRefreshing?: boolean;
}

export const IconBeautifierModal: React.FC<IconBeautifierModalProps> = ({
  isOpen,
  matches,
  onClose,
  onApply,
  onSearchWeb,
  isSearchingWeb = false,
  onRefresh,
  isRefreshing = false,
}) => {
  const [matchItems, setMatchItems] = useState<IconMatchItem[]>(matches);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set(matches.map((m) => m.id)));
  const [activeProvider, setActiveProvider] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [localSearching, setLocalSearching] = useState(false);
  const [localRefreshing, setLocalRefreshing] = useState(false);
  const [includeMapped, setIncludeMapped] = useState(false);

  // Manual icon replacement picker state
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [pickerSearch, setPickerSearch] = useState('');
  const [pickerProvider, setPickerProvider] = useState<string>('all');

  // Sync state whenever matches prop updates
  useEffect(() => {
    setMatchItems(matches);
    setSelectedIds(new Set(matches.filter((m) => m.selected !== false).map((m) => m.id)));
  }, [matches]);

  const editingItem = useMemo(() => {
    if (!editingItemId) return null;
    return matchItems.find((m) => m.id === editingItemId) || null;
  }, [editingItemId, matchItems]);

  const providers = useMemo(() => {
    const counts = new Map<string, number>();
    matchItems.forEach((m) => {
      counts.set(m.provider, (counts.get(m.provider) || 0) + 1);
    });
    return Array.from(counts.entries()).map(([provider, count]) => ({
      provider,
      count,
    }));
  }, [matchItems]);

  const filteredMatches = useMemo(() => {
    return matchItems.filter((m) => {
      if (activeProvider !== 'all' && m.provider !== activeProvider) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          m.originalLabel.toLowerCase().includes(q) ||
          m.matchedTechnology.toLowerCase().includes(q) ||
          m.category.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [matchItems, activeProvider, searchQuery]);

  // Filter available icons for the picker modal
  const filteredPickerIcons = useMemo(() => {
    return ALL_AVAILABLE_ICONS.filter((opt) => {
      if (pickerProvider !== 'all') {
        if (pickerProvider === 'Reset' && opt.style === 'reset') return true;
        if (opt.provider !== pickerProvider) return false;
      }
      if (pickerSearch.trim()) {
        const q = pickerSearch.toLowerCase();
        return (
          opt.name.toLowerCase().includes(q) ||
          opt.category.toLowerCase().includes(q) ||
          opt.provider.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [pickerProvider, pickerSearch]);

  if (!isOpen) return null;

  const toggleSelect = (id: string) => {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedIds(next);
  };

  const selectAll = () => {
    setSelectedIds(new Set(matchItems.map((m) => m.id)));
  };

  const deselectAll = () => {
    setSelectedIds(new Set());
  };

  const handleApply = () => {
    onApply(Array.from(selectedIds), matchItems);
    onClose();
  };

  const handleTriggerWebSearch = async () => {
    if (!onSearchWeb || isSearchingWeb || localSearching) return;
    try {
      setLocalSearching(true);
      await onSearchWeb();
    } finally {
      setLocalSearching(false);
    }
  };

  const handleTriggerRefresh = async (includeAllNodes: boolean) => {
    if (!onRefresh || isRefreshing || localRefreshing) return;
    try {
      setLocalRefreshing(true);
      await onRefresh(includeAllNodes);
    } finally {
      setLocalRefreshing(false);
    }
  };

  const handleSelectNewIcon = (option: AvailableIconOption) => {
    if (!editingItemId) return;
    setMatchItems((prev) =>
      prev.map((m) => {
        if (m.id === editingItemId) {
          return {
            ...m,
            matchedTechnology: option.name,
            provider: option.provider,
            badgeColor: option.badgeColor,
            category: option.category,
            newStyle: option.style,
            logoUrl: option.logoUrl,
            targetW: option.targetW,
            targetH: option.targetH,
            selected: true,
          };
        }
        return m;
      })
    );
    setSelectedIds((prev) => new Set([...prev, editingItemId]));
    setEditingItemId(null);
    setPickerSearch('');
  };

  const isBusy = isSearchingWeb || localSearching || isRefreshing || localRefreshing;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-purple-50/70 via-indigo-50/40 to-slate-50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-purple-600 text-white flex items-center justify-center shadow-sm">
              <Sparkles className="w-5 h-5 text-white" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <span>Icon Beautifier</span>
                <span className="px-2 py-0.5 text-[11px] font-semibold bg-purple-100 text-purple-700 rounded-full">
                  Official Cloud & Web Logos
                </span>
              </h3>
              <p className="text-xs text-slate-500">
                Replace generic boxes with official AWS, GCP, Azure, databases, and third-party SaaS brand logos
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {onRefresh && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => handleTriggerRefresh(includeMapped)}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold shadow-2xs transition-all cursor-pointer disabled:opacity-50"
                title="Re-scan diagram components to refresh icons"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${localRefreshing || isRefreshing ? 'animate-spin text-purple-600' : 'text-slate-500'}`} />
                <span>Re-scan Diagram</span>
              </button>
            )}

            {onSearchWeb && (
              <button
                type="button"
                disabled={isBusy}
                onClick={handleTriggerWebSearch}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white rounded-lg text-xs font-semibold shadow-xs transition-all cursor-pointer disabled:opacity-50"
                title="Search web for 3rd-party vendor and software brand logos"
              >
                {isSearchingWeb || localSearching ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Searching...</span>
                  </>
                ) : (
                  <>
                    <Globe className="w-3.5 h-3.5" />
                    <span>Search Web Logos</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Filter Bar, Re-Scan Toggle, & Search */}
        <div className="px-6 py-2.5 border-b border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3 text-xs">
          {/* Provider Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto py-0.5">
            <button
              type="button"
              onClick={() => setActiveProvider('all')}
              className={`px-2.5 py-1 rounded-lg font-semibold transition-all cursor-pointer ${
                activeProvider === 'all'
                  ? 'bg-purple-600 text-white shadow-xs'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
              }`}
            >
              All ({matchItems.length})
            </button>
            {providers.map((p) => (
              <button
                key={p.provider}
                type="button"
                onClick={() => setActiveProvider(p.provider)}
                className={`px-2.5 py-1 rounded-lg font-semibold transition-all cursor-pointer ${
                  activeProvider === p.provider
                    ? 'bg-purple-600 text-white shadow-xs'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                {p.provider} ({p.count})
              </button>
            ))}
          </div>

          {/* Re-Scan Toggle & Search Input */}
          <div className="flex items-center gap-2.5 w-full sm:w-auto">
            {onRefresh && (
              <label
                className="flex items-center gap-1.5 text-[11px] text-slate-600 font-medium cursor-pointer select-none bg-white px-2 py-1 rounded-lg border border-slate-200 hover:border-purple-300"
                title="When enabled, also lists components that already have icons so you can change or fix them"
              >
                <input
                  type="checkbox"
                  checked={includeMapped}
                  onChange={(e) => {
                    const next = e.target.checked;
                    setIncludeMapped(next);
                    handleTriggerRefresh(next);
                  }}
                  className="rounded text-purple-600 focus:ring-purple-500 w-3.5 h-3.5 cursor-pointer"
                />
                <span>Include already beautified</span>
              </label>
            )}

            <div className="relative flex-1 sm:w-44">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search components..."
                className="w-full pl-8 pr-2.5 py-1 bg-white border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-purple-500 text-slate-700"
              />
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={selectAll}
                className="px-2 py-1 text-[11px] font-medium text-purple-700 hover:bg-purple-50 rounded transition-colors cursor-pointer"
              >
                Select All
              </button>
              <button
                type="button"
                onClick={deselectAll}
                className="px-2 py-1 text-[11px] font-medium text-slate-500 hover:bg-slate-100 rounded transition-colors cursor-pointer"
              >
                Clear
              </button>
            </div>
          </div>
        </div>

        {/* Content List */}
        <div className="px-6 py-4 overflow-y-auto flex-1 divide-y divide-slate-100">
          {filteredMatches.length === 0 ? (
            <div className="text-center py-12 text-slate-400">
              <Layers className="w-10 h-10 mx-auto mb-2 opacity-40 text-slate-400" />
              <div className="text-sm font-semibold text-slate-600">
                {matchItems.length === 0 ? 'No matched components found on canvas' : 'No components match this filter'}
              </div>
              <div className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                {matchItems.length === 0
                  ? 'Try clicking "Re-scan Diagram" or search the web for third-party vendors and SaaS brand logos.'
                  : "Try selecting 'All' or clearing your search query."}
              </div>
              <div className="mt-4 flex items-center justify-center gap-2">
                {onRefresh && (
                  <button
                    type="button"
                    onClick={() => {
                      setIncludeMapped(true);
                      handleTriggerRefresh(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-semibold shadow-2xs transition-all cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Force Re-scan All Nodes</span>
                  </button>
                )}
                {onSearchWeb && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={handleTriggerWebSearch}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-xl text-xs font-bold shadow-md hover:shadow-lg transition-all cursor-pointer disabled:opacity-50"
                  >
                    <Globe className="w-3.5 h-3.5" />
                    <span>Search Web Logos</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            filteredMatches.map((item) => {
              const isChecked = selectedIds.has(item.id);
              return (
                <div
                  key={item.id}
                  onClick={() => toggleSelect(item.id)}
                  className={`py-2.5 px-3 rounded-xl flex items-center justify-between gap-3 cursor-pointer transition-all ${
                    isChecked
                      ? 'bg-purple-50/40 hover:bg-purple-50/70 border border-purple-200/50'
                      : 'hover:bg-slate-50 border border-transparent'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <button
                      type="button"
                      className="text-purple-600 shrink-0"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleSelect(item.id);
                      }}
                    >
                      {isChecked ? (
                        <CheckSquare className="w-4 h-4 text-purple-600 fill-purple-100" />
                      ) : (
                        <Square className="w-4 h-4 text-slate-300" />
                      )}
                    </button>

                    {item.logoUrl ? (
                      <img
                        src={item.logoUrl}
                        alt={item.matchedTechnology}
                        className="w-7 h-7 object-contain rounded-md bg-white p-0.5 border border-slate-200 shadow-2xs shrink-0"
                        onError={(e) => {
                          (e.target as HTMLElement).style.display = 'none';
                        }}
                      />
                    ) : (
                      <span
                        className="w-5 h-5 rounded-md inline-block shrink-0 shadow-2xs border border-white"
                        style={{ backgroundColor: item.badgeColor }}
                      />
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-800 truncate" title={item.originalLabel}>
                          {item.originalLabel}
                        </span>
                        <ArrowRight className="w-3 h-3 text-slate-400 shrink-0" />
                        <span className="text-xs font-semibold text-purple-700 flex items-center gap-1">
                          <span>{item.matchedTechnology}</span>
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 flex items-center gap-2 mt-0.5">
                        <span className="font-medium text-slate-500">{item.provider}</span>
                        <span>&bull;</span>
                        <span>{item.category}</span>
                      </div>
                    </div>
                  </div>

                  {/* Actions: Change / Replace Icon button & Provider Pill */}
                  <div className="shrink-0 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingItemId(item.id);
                        setPickerSearch('');
                      }}
                      className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:text-purple-700 bg-white hover:bg-purple-50 border border-slate-200 hover:border-purple-300 rounded-lg shadow-2xs transition-all cursor-pointer"
                      title="Choose a different icon or revert to standard box"
                    >
                      <Edit3 className="w-3 h-3 text-purple-600" />
                      <span>Change Icon</span>
                    </button>

                    {item.source === 'web' ? (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-700 flex items-center gap-1 shadow-2xs">
                        <Globe className="w-2.5 h-2.5" />
                        <span>Web</span>
                      </span>
                    ) : (
                      <span
                        className="px-2 py-0.5 rounded text-[10px] font-bold text-white shadow-2xs"
                        style={{ backgroundColor: item.badgeColor }}
                      >
                        {item.provider}
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between gap-4">
          <div className="flex items-center gap-1.5 text-[11px] text-emerald-700 font-medium">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Arrows and layout connections remain 100% undisturbed</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-200 hover:bg-slate-100 text-slate-700 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={selectedIds.size === 0}
              onClick={handleApply}
              className="px-4 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 active:from-purple-800 active:to-indigo-800 text-white rounded-xl text-xs font-bold shadow-md hover:shadow-lg transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Apply {selectedIds.size} Icons</span>
            </button>
          </div>
        </div>
      </div>

      {/* Manual Icon Selector Popover / Sub-Modal */}
      {editingItem && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-100">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl max-h-[80vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-100">
            {/* Header */}
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-slate-50 via-purple-50/30 to-slate-50">
              <div>
                <h4 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <span>Select Icon for:</span>
                  <span className="text-purple-700 font-extrabold truncate max-w-xs">"{editingItem.originalLabel}"</span>
                </h4>
                <p className="text-[11px] text-slate-500">Pick any official cloud, database, or SaaS logo</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingItemId(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Picker Search & Category Filters */}
            <div className="p-3 border-b border-slate-100 bg-slate-50/60 space-y-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  autoFocus
                  value={pickerSearch}
                  onChange={(e) => setPickerSearch(e.target.value)}
                  placeholder="Search 40+ icons (Snowflake, Kafka, DynamoDB, Postgres, Redis...)..."
                  className="w-full pl-8 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-1 focus:ring-purple-500 text-slate-700"
                />
              </div>

              {/* Provider Category Chips */}
              <div className="flex items-center gap-1.5 overflow-x-auto py-0.5">
                {['all', 'Database', 'AWS', 'GCP', 'Azure', 'DevOps', 'SaaS', 'Reset'].map((prov) => (
                  <button
                    key={prov}
                    type="button"
                    onClick={() => setPickerProvider(prov)}
                    className={`px-2 py-0.5 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${
                      pickerProvider === prov
                        ? 'bg-purple-600 text-white shadow-2xs'
                        : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {prov === 'all' ? 'All Icons' : prov}
                  </button>
                ))}
              </div>
            </div>

            {/* Icon Grid */}
            <div className="p-4 overflow-y-auto flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
              {filteredPickerIcons.map((opt) => {
                const isCurrent = editingItem.matchedTechnology === opt.name;
                const isReset = opt.style === 'reset';

                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => handleSelectNewIcon(opt)}
                    className={`p-2.5 rounded-xl border text-left flex items-center gap-3 transition-all cursor-pointer ${
                      isCurrent
                        ? 'border-purple-500 bg-purple-50/50 ring-1 ring-purple-500'
                        : isReset
                        ? 'border-slate-300 bg-slate-50/70 hover:bg-slate-100 hover:border-slate-400'
                        : 'border-slate-200 hover:border-purple-300 hover:bg-purple-50/20'
                    }`}
                  >
                    {opt.logoUrl ? (
                      <img
                        src={opt.logoUrl}
                        alt={opt.name}
                        className="w-7 h-7 object-contain rounded-md bg-white p-0.5 border border-slate-200 shadow-2xs shrink-0"
                      />
                    ) : isReset ? (
                      <div className="w-7 h-7 rounded-md bg-slate-200 border border-slate-300 flex items-center justify-center shrink-0">
                        <RotateCcw className="w-3.5 h-3.5 text-slate-600" />
                      </div>
                    ) : (
                      <span
                        className="w-5 h-5 rounded-md inline-block shrink-0 shadow-2xs border border-white"
                        style={{ backgroundColor: opt.badgeColor }}
                      />
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-slate-800 truncate flex items-center justify-between">
                        <span>{opt.name}</span>
                        {isCurrent && <Check className="w-3.5 h-3.5 text-purple-600 shrink-0 ml-1" />}
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {opt.category} &bull; {opt.provider}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Footer with quick Cancel */}
            <div className="px-5 py-2.5 border-t border-slate-100 bg-slate-50 flex items-center justify-between">
              <span className="text-[11px] text-slate-400">Clicking an icon updates this component immediately</span>
              <button
                type="button"
                onClick={() => setEditingItemId(null)}
                className="px-3 py-1 border border-slate-200 hover:bg-slate-100 text-slate-600 rounded-lg text-xs font-medium cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
