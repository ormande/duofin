import React, { useState } from 'react';
import {
  AccountCategory,
  Category,
  TagItem,
  WorkspaceData,
} from '../types/finance';
import { DynamicIcon } from '../lib/icons';
import { AppModal } from './ui/AppModal';
import { AppSelect } from './ui/AppSelect';
import { AppCheckbox } from './ui/AppCheckbox';
import { IconAndColorPicker } from './ui/IconAndColorPicker';
import {
  Plus,
  Edit3,
  Trash2,
  Tag as TagIcon,
  ArrowDownCircle,
  ArrowUpCircle,
  CornerDownRight,
  Landmark,
  TrendingUp,
  AlertTriangle,
} from 'lucide-react';

interface CategoriesViewProps {
  workspace: WorkspaceData;
  onSaveCategory: (cat: Category, isEdit: boolean) => void;
  onDeleteCategory: (catId: string, reassignToId?: string) => void;
  onSaveTag: (tag: TagItem, isEdit: boolean) => void;
  onDeleteTag: (tagId: string) => void;
  onSaveAccountCategory: (cat: AccountCategory, isEdit: boolean) => void;
  onDeleteAccountCategory: (catId: string, reassignToId?: string) => void;
}

export function CategoriesView({
  workspace,
  onSaveCategory,
  onDeleteCategory,
  onSaveTag,
  onDeleteTag,
  onSaveAccountCategory,
  onDeleteAccountCategory,
}: CategoriesViewProps) {
  const [activeTab, setActiveTab] = useState<
    'expense' | 'income' | 'accounts' | 'tags'
  >('expense');

  // Category Modal State (Despesas e Receitas)
  const [isCatModalOpen, setIsCatModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<Category | null>(null);
  const [catName, setCatName] = useState('');
  const [catType, setCatType] = useState<'expense' | 'income'>('expense');
  const [catParentId, setCatParentId] = useState<string>('');
  const [catIcon, setCatIcon] = useState('Utensils');
  const [catColor, setCatColor] = useState('#1877F2');

  // Delete Category Modal State
  const [catToDelete, setCatToDelete] = useState<Category | null>(null);
  const [reassignId, setReassignId] = useState<string>('');

  // Account Category Modal State (Fase C — contas_cat)
  const [isAccountCatModalOpen, setIsAccountCatModalOpen] = useState(false);
  const [editingAccountCat, setEditingAccountCat] = useState<AccountCategory | null>(null);
  const [accountCatName, setAccountCatName] = useState('');
  const [accountCatIcon, setAccountCatIcon] = useState('Landmark');
  const [accountCatColor, setAccountCatColor] = useState('#1877F2');
  const [accountCatIsInvestment, setAccountCatIsInvestment] = useState(false);

  // Delete Account Category Modal State
  const [accountCatToDelete, setAccountCatToDelete] = useState<AccountCategory | null>(null);
  const [reassignAccountCatId, setReassignAccountCatId] = useState<string>('');

  // Tag Modal State
  const [isTagModalOpen, setIsTagModalOpen] = useState(false);
  const [editingTag, setEditingTag] = useState<TagItem | null>(null);
  const [tagName, setTagName] = useState('');
  const [tagColor, setTagColor] = useState('#1877F2');
  const [tagIconDummy, setTagIconDummy] = useState('Tag');

  const openCreateCat = (type: 'expense' | 'income', parentId = '') => {
    setEditingCat(null);
    setCatName('');
    setCatType(type);
    setCatParentId(parentId);
    const parentObj = workspace.categories.find((c) => c.id === parentId);
    setCatIcon(parentObj ? parentObj.icon : type === 'expense' ? 'Utensils' : 'Briefcase');
    setCatColor(parentObj ? parentObj.color : type === 'expense' ? '#F97316' : '#109868');
    setIsCatModalOpen(true);
  };

  const openEditCat = (cat: Category) => {
    setEditingCat(cat);
    setCatName(cat.name);
    setCatType(cat.type);
    setCatParentId(cat.parentId || '');
    setCatIcon(cat.icon);
    setCatColor(cat.color);
    setIsCatModalOpen(true);
  };

  const handleSaveCategoryForm = (e: React.FormEvent) => {
    e.preventDefault();
    const obj: Category = {
      id: editingCat ? editingCat.id : `cat-${Date.now()}`,
      name: catName.trim() || 'Nova Categoria',
      type: catType,
      icon: catIcon,
      color: catColor,
      parentId: catParentId || null,
    };
    onSaveCategory(obj, Boolean(editingCat));
    setIsCatModalOpen(false);
  };

  // Account Categories Handlers (Fase C)
  const openCreateAccountCat = () => {
    setEditingAccountCat(null);
    setAccountCatName('');
    setAccountCatIcon('Landmark');
    setAccountCatColor('#1877F2');
    setAccountCatIsInvestment(false);
    setIsAccountCatModalOpen(true);
  };

  const openEditAccountCat = (cat: AccountCategory) => {
    setEditingAccountCat(cat);
    setAccountCatName(cat.name);
    setAccountCatIcon(cat.icon);
    setAccountCatColor(cat.color);
    setAccountCatIsInvestment(Boolean(cat.isInvestment));
    setIsAccountCatModalOpen(true);
  };

  const handleSaveAccountCatForm = (e: React.FormEvent) => {
    e.preventDefault();
    const obj: AccountCategory = {
      id: editingAccountCat ? editingAccountCat.id : `cat-acc-${Date.now()}`,
      name: accountCatName.trim() || 'Nova Categoria de Conta',
      icon: accountCatIcon,
      color: accountCatColor,
      isInvestment: accountCatIsInvestment,
    };
    onSaveAccountCategory(obj, Boolean(editingAccountCat));
    setIsAccountCatModalOpen(false);
  };

  const openCreateTag = () => {
    setEditingTag(null);
    setTagName('');
    setTagColor('#06B6D4');
    setIsTagModalOpen(true);
  };

  const openEditTag = (t: TagItem) => {
    setEditingTag(t);
    setTagName(t.name);
    setTagColor(t.color);
    setIsTagModalOpen(true);
  };

  const handleSaveTagForm = (e: React.FormEvent) => {
    e.preventDefault();
    const obj: TagItem = {
      id: editingTag ? editingTag.id : `tag-${Date.now()}`,
      name: tagName.trim().replace(/^#/, '') || 'Tag',
      color: tagColor,
    };
    onSaveTag(obj, Boolean(editingTag));
    setIsTagModalOpen(false);
  };

  const parentCategories = workspace.categories.filter(
    (c) => !c.parentId && c.type === (activeTab === 'income' ? 'income' : 'expense')
  );

  const accountCategories = workspace.accountCategories || [];

  return (
    <div className="space-y-4 pb-20">
      {/* Header Solid Card */}
      <div className="mf-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-extrabold text-white">
            Categorias & tags
          </h2>
          <p className="text-xs text-slate-400">
            Personalize categorias de despesas, receitas, contas bancárias e tags
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex items-center gap-2">
          {activeTab === 'accounts' ? (
            <button
              type="button"
              onClick={openCreateAccountCat}
              className="px-4 py-2.5 rounded-xl btn-vivid-blue text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap col-span-2 sm:col-span-1"
            >
              <Plus size={14} />
              Nova categoria de conta
            </button>
          ) : activeTab === 'tags' ? (
            <button
              type="button"
              onClick={openCreateTag}
              className="px-4 py-2.5 rounded-xl btn-vivid-blue text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap col-span-2 sm:col-span-1"
            >
              <Plus size={14} />
              Nova tag
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={openCreateTag}
                className="px-3.5 py-2.5 rounded-xl mf-card-interactive text-xs font-bold text-[#1877F2] hover:text-white flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <TagIcon size={14} />
                Nova tag
              </button>

              <button
                type="button"
                onClick={() =>
                  openCreateCat(activeTab === 'income' ? 'income' : 'expense')
                }
                className="px-4 py-2.5 rounded-xl btn-vivid-blue text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus size={14} />
                Nova categoria
              </button>
            </>
          )}
        </div>
      </div>

      {/* Segmented 4-Tab Bar */}
      <div className="mf-card p-1.5 grid grid-cols-2 sm:grid-cols-4 gap-1.5 max-w-lg">
        <button
          type="button"
          onClick={() => setActiveTab('expense')}
          className={`py-2 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
            activeTab === 'expense'
              ? 'bg-[#D94332] text-white shadow-sm'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <ArrowDownCircle size={14} className="shrink-0" />
          <span>Despesas</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('income')}
          className={`py-2 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
            activeTab === 'income'
              ? 'bg-[#109868] text-white shadow-sm'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <ArrowUpCircle size={14} className="shrink-0" />
          <span>Receitas</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('accounts')}
          className={`py-2 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
            activeTab === 'accounts'
              ? 'bg-[#1877F2] text-white shadow-sm'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Landmark size={14} className="shrink-0" />
          <span>Contas ({accountCategories.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('tags')}
          className={`py-2 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
            activeTab === 'tags'
              ? 'bg-[#06B6D4] text-white shadow-sm'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <TagIcon size={14} className="shrink-0" />
          <span>Tags ({workspace.tags.length})</span>
        </button>
      </div>

      {/* =========================================================
          ABA 1 & 2: CATEGORIAS DE DESPESAS E RECEITAS
         ========================================================= */}
      {activeTab === 'expense' || activeTab === 'income' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {parentCategories.map((cat) => {
            const subcats = workspace.categories.filter((s) => s.parentId === cat.id);
            const txCount = workspace.transactions.filter(
              (t) => t.categoryId === cat.id || subcats.some((s) => s.id === t.subcategoryId)
            ).length;

            return (
              <div
                key={cat.id}
                className="mf-card p-4 sm:p-5 space-y-3.5 flex flex-col justify-between"
              >
                <div className="space-y-3">
                  {/* Categoria Pai */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="w-10 h-10 rounded-full flex items-center justify-center text-white shrink-0 shadow-sm"
                        style={{ backgroundColor: cat.color }}
                      >
                        <DynamicIcon name={cat.icon} size={18} />
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-extrabold text-white truncate">
                          {cat.name}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {subcats.length} subcategorias • {txCount} lançamentos
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditCat(cat)}
                        className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white cursor-pointer"
                        title="Editar Categoria"
                      >
                        <Edit3 size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCatToDelete(cat);
                          setReassignId(
                            parentCategories.find((c) => c.id !== cat.id)?.id || ''
                          );
                        }}
                        className="p-1.5 rounded-lg bg-white/5 hover:bg-[#D94332]/20 text-slate-300 hover:text-[#D94332] cursor-pointer"
                        title="Excluir Categoria"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>

                  {/* Subcategorias List */}
                  {subcats.length > 0 && (
                    <div className="space-y-1.5 pt-2 border-t border-white/10">
                      {subcats.map((sub) => (
                        <div
                          key={sub.id}
                          className="flex items-center justify-between p-2 rounded-xl bg-black/20 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <CornerDownRight size={13} className="text-slate-400 shrink-0" />
                            <span
                              className="w-5 h-5 rounded-full flex items-center justify-center text-white shrink-0"
                              style={{ backgroundColor: sub.color }}
                            >
                              <DynamicIcon name={sub.icon} size={11} />
                            </span>
                            <span className="font-semibold text-slate-200 truncate">
                              {sub.name}
                            </span>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => openEditCat(sub)}
                              className="p-1 rounded-md hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
                            >
                              <Edit3 size={12} />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setCatToDelete(sub);
                                setReassignId(cat.id);
                              }}
                              className="p-1 rounded-md hover:bg-[#D94332]/20 text-slate-400 hover:text-[#D94332] cursor-pointer"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Botão Adicionar Subcategoria */}
                <button
                  type="button"
                  onClick={() => openCreateCat(cat.type, cat.id)}
                  className="w-full mt-2 py-1.5 rounded-xl border border-dashed border-white/20 text-xs font-bold text-slate-300 hover:text-white hover:border-[#1877F2] hover:bg-[#1877F2]/10 transition flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus size={13} />
                  Adicionar subcategoria
                </button>
              </div>
            );
          })}
        </div>
      ) : activeTab === 'accounts' ? (
        /* =========================================================
           ABA 3: CATEGORIAS DE CONTAS BANCÁRIAS (Fase C — contas_cat)
           ========================================================= */
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {accountCategories.map((accCat) => {
              const linkedAccounts = workspace.accounts.filter(
                (a) => a.accountCategoryId === accCat.id
              );

              return (
                <div
                  key={accCat.id}
                  className="mf-card p-4 sm:p-5 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="w-10 h-10 rounded-full flex items-center justify-center text-white shrink-0 shadow-sm"
                        style={{ backgroundColor: accCat.color }}
                      >
                        <DynamicIcon name={accCat.icon} size={18} />
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-extrabold text-white truncate">
                            {accCat.name}
                          </span>
                          {accCat.isInvestment && (
                            <span
                              className="px-1.5 py-0.5 rounded-md bg-[#06B6D4]/20 border border-[#06B6D4]/40 text-[#06B6D4] text-[9px] font-bold flex items-center gap-0.5 shrink-0"
                              title="Categoria de investimentos"
                            >
                              <TrendingUp size={9} />
                              Investimento
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          {linkedAccounts.length}{' '}
                          {linkedAccounts.length === 1 ? 'conta associada' : 'contas associadas'}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditAccountCat(accCat)}
                        className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white cursor-pointer"
                        title="Editar Categoria de Conta"
                      >
                        <Edit3 size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAccountCatToDelete(accCat);
                          setReassignAccountCatId(
                            accountCategories.find((c) => c.id !== accCat.id)?.id || ''
                          );
                        }}
                        className="p-1.5 rounded-lg bg-white/5 hover:bg-[#D94332]/20 text-slate-300 hover:text-[#D94332] cursor-pointer"
                        title="Excluir Categoria de Conta"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>

                  {/* Contas vinculadas a esta categoria */}
                  {linkedAccounts.length > 0 && (
                    <div className="p-2.5 rounded-xl bg-black/20 border border-white/5 space-y-1">
                      <div className="text-[10px] uppercase font-bold text-slate-400">
                        Contas nesta categoria:
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {linkedAccounts.map((a) => (
                          <span
                            key={a.id}
                            className="px-2 py-0.5 rounded-md bg-white/10 text-white text-[11px] font-semibold truncate max-w-[140px]"
                          >
                            {a.name}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* =========================================================
           ABA 4: TAGS PERSONALIZADAS
           ========================================================= */
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
          {workspace.tags.map((tag) => {
            const usageCount = workspace.transactions.filter((t) =>
              t.tags?.includes(tag.id)
            ).length;

            return (
              <div
                key={tag.id}
                className="mf-card p-3 flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-3 h-3 rounded-full shrink-0"
                    style={{ backgroundColor: tag.color }}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">
                      #{tag.name}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {usageCount} {usageCount === 1 ? 'uso' : 'usos'}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditTag(tag)}
                    className="p-1 rounded-md hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
                  >
                    <Edit3 size={11} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteTag(tag.id)}
                    className="p-1 rounded-md hover:bg-[#D94332]/20 text-slate-400 hover:text-[#D94332] cursor-pointer"
                  >
                    <Trash2 size={11} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Criar / Editar Categoria de Despesa / Receita */}
      <AppModal
        isOpen={isCatModalOpen}
        onClose={() => setIsCatModalOpen(false)}
        title={
          editingCat
            ? `Editar ${editingCat.parentId ? 'subcategoria' : 'categoria'}`
            : catParentId
            ? 'Nova subcategoria'
            : 'Nova categoria'
        }
        headerColor={catColor}
      >
        <form onSubmit={handleSaveCategoryForm} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                Nome da categoria
              </label>
              <input
                type="text"
                required
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                placeholder="Ex: Alimentação, Supermercado, Pets..."
                className="w-full mf-input rounded-xl px-4 py-2.5 text-sm text-white"
              />
            </div>

            <AppSelect
              label="Tipo"
              value={catType}
              onChange={(v) => {
                setCatType(v as 'expense' | 'income');
                setCatParentId('');
              }}
              options={[
                { value: 'expense', label: 'Despesa (Saída)', icon: 'TrendingDown', color: '#D94332' },
                { value: 'income', label: 'Receita (Entrada)', icon: 'TrendingUp', color: '#109868' },
              ]}
            />
          </div>

          <AppSelect
            label="Hierarquia (Principal ou Subcategoria)"
            value={catParentId}
            onChange={setCatParentId}
            options={[
              { value: '', label: 'É uma Categoria Principal (Raiz)', icon: 'Layers', color: '#1877F2' },
              ...workspace.categories
                .filter((c) => !c.parentId && c.type === catType && c.id !== editingCat?.id)
                .map((p) => ({
                  value: p.id,
                  label: `Subcategoria de: ${p.name}`,
                  icon: p.icon,
                  color: p.color,
                })),
            ]}
          />

          <IconAndColorPicker
            selectedIcon={catIcon}
            onSelectIcon={setCatIcon}
            selectedColor={catColor}
            onSelectColor={setCatColor}
          />

          <div className="flex justify-end gap-2.5 pt-3 border-t border-white/10">
            <button
              type="button"
              onClick={() => setIsCatModalOpen(false)}
              className="px-4 py-2.5 rounded-xl mf-card-interactive text-xs font-bold text-slate-300 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl btn-vivid-blue text-xs font-bold text-white cursor-pointer"
            >
              Salvar categoria
            </button>
          </div>
        </form>
      </AppModal>

      {/* =========================================================
          MODAL: CRIAR / EDITAR CATEGORIA DE CONTA (Fase C)
         ========================================================= */}
      <AppModal
        isOpen={isAccountCatModalOpen}
        onClose={() => setIsAccountCatModalOpen(false)}
        title={editingAccountCat ? 'Editar categoria de conta' : 'Nova categoria de conta'}
        headerColor={accountCatColor}
      >
        <form onSubmit={handleSaveAccountCatForm} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
              Nome da categoria de conta
            </label>
            <input
              type="text"
              required
              value={accountCatName}
              onChange={(e) => setAccountCatName(e.target.value)}
              placeholder="Ex: Conta Corrente, Carteira, Cripto, Reserva, Benefícios..."
              className="w-full mf-input rounded-xl px-4 py-2.5 text-sm text-white"
            />
          </div>

          <div className="p-3 rounded-xl bg-white/5 border border-white/10">
            <AppCheckbox
              checked={accountCatIsInvestment}
              onChange={setAccountCatIsInvestment}
              color="#06B6D4"
              label={
                <div className="font-bold text-white flex items-center gap-1.5">
                  <TrendingUp size={13} className="text-[#06B6D4]" />
                  Esta categoria representa investimentos
                </div>
              }
              description="Exibe badge de investimento no card e sinaliza ativos para controle de patrimônio."
            />
          </div>

          <IconAndColorPicker
            selectedIcon={accountCatIcon}
            onSelectIcon={setAccountCatIcon}
            selectedColor={accountCatColor}
            onSelectColor={setAccountCatColor}
          />

          <div className="flex justify-end gap-2.5 pt-3 border-t border-white/10">
            <button
              type="button"
              onClick={() => setIsAccountCatModalOpen(false)}
              className="px-4 py-2.5 rounded-xl mf-card-interactive text-xs font-bold text-slate-300 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl btn-vivid-blue text-xs font-bold text-white cursor-pointer"
            >
              Salvar categoria de conta
            </button>
          </div>
        </form>
      </AppModal>

      {/* Modal Excluir Categoria de Conta com Reatribuição */}
      <AppModal
        isOpen={Boolean(accountCatToDelete)}
        onClose={() => setAccountCatToDelete(null)}
        title={`Excluir categoria de conta — ${accountCatToDelete?.name}`}
        maxWidth="sm"
        headerColor="#D94332"
      >
        <div className="space-y-4">
          <p className="text-xs text-slate-300">
            Para qual categoria deseja mover as contas que estavam vinculadas a{' '}
            <strong>{accountCatToDelete?.name}</strong>?
          </p>

          <AppSelect
            label="Reatribuir contas vinculadas para:"
            value={reassignAccountCatId}
            onChange={setReassignAccountCatId}
            options={accountCategories
              .filter((c) => c.id !== accountCatToDelete?.id)
              .map((c) => ({
                value: c.id,
                label: c.name,
                icon: c.icon,
                color: c.color,
              }))}
          />

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAccountCatToDelete(null)}
              className="px-4 py-2 rounded-xl mf-card-interactive text-xs font-bold text-slate-300 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => {
                if (accountCatToDelete) {
                  onDeleteAccountCategory(accountCatToDelete.id, reassignAccountCatId);
                }
                setAccountCatToDelete(null);
              }}
              className="px-4 py-2 rounded-xl btn-vivid-crimson text-xs font-bold text-white cursor-pointer"
            >
              Excluir categoria de conta
            </button>
          </div>
        </div>
      </AppModal>

      {/* Modal Excluir Categoria Normal com Reatribuição */}
      <AppModal
        isOpen={Boolean(catToDelete)}
        onClose={() => setCatToDelete(null)}
        title={`Excluir categoria — ${catToDelete?.name}`}
        maxWidth="sm"
        headerColor="#D94332"
      >
        <div className="space-y-4">
          <p className="text-xs text-slate-300">
            Para qual categoria deseja mover os lançamentos que estavam vinculados a{' '}
            <strong>{catToDelete?.name}</strong>?
          </p>

          <AppSelect
            label="Transferir lançamentos existentes para:"
            value={reassignId}
            onChange={setReassignId}
            options={workspace.categories
              .filter((c) => !c.parentId && c.id !== catToDelete?.id)
              .map((c) => ({
                value: c.id,
                label: c.name,
                icon: c.icon,
                color: c.color,
              }))}
          />

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCatToDelete(null)}
              className="px-4 py-2 rounded-xl mf-card-interactive text-xs font-bold text-slate-300 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => {
                if (catToDelete) onDeleteCategory(catToDelete.id, reassignId);
                setCatToDelete(null);
              }}
              className="px-4 py-2 rounded-xl btn-vivid-crimson text-xs font-bold text-white cursor-pointer"
            >
              Excluir categoria
            </button>
          </div>
        </div>
      </AppModal>

      {/* Modal Criar / Editar Tag */}
      <AppModal
        isOpen={isTagModalOpen}
        onClose={() => setIsTagModalOpen(false)}
        title={editingTag ? 'Editar tag' : 'Nova tag (#Etiqueta)'}
        maxWidth="md"
        headerColor={tagColor}
      >
        <form onSubmit={handleSaveTagForm} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
              Nome da tag (sem #)
            </label>
            <input
              type="text"
              required
              value={tagName}
              onChange={(e) => setTagName(e.target.value)}
              placeholder="Ex: ViagemFerias, Casamento, Reforma..."
              className="w-full mf-input rounded-xl px-4 py-2.5 text-sm text-white"
            />
          </div>

          <IconAndColorPicker
            selectedIcon={tagIconDummy}
            onSelectIcon={setTagIconDummy}
            selectedColor={tagColor}
            onSelectColor={setTagColor}
          />

          <div className="flex justify-end gap-2 pt-3 border-t border-white/10">
            <button
              type="button"
              onClick={() => setIsTagModalOpen(false)}
              className="px-4 py-2 rounded-xl mf-card-interactive text-xs font-bold text-slate-300 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl btn-vivid-blue text-xs font-bold text-white cursor-pointer"
            >
              Salvar tag
            </button>
          </div>
        </form>
      </AppModal>
    </div>
  );
}
