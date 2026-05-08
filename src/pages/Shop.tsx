import React, { useState, useEffect } from 'react';
import { api } from '../api';
import { Product, Order, OrderItem, ProductExtra } from '../types';
import { motion, AnimatePresence } from 'motion/react';
import { 
  ShoppingBag, 
  Plus, 
  Trash2, 
  CheckCircle2, 
  XCircle, 
  Package, 
  ShoppingCart, 
  PlusCircle, 
  MinusCircle, 
  Clock,
  Camera,
  Tag,
  Settings2,
  ChevronRight,
  UserCircle,
  X,
  Minus,
  ArrowRight
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import Modal from '../components/Modal';

export default function Shop({ user }: { user: any }) {
  const { t } = useLanguage();
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [adminOrders, setAdminOrders] = useState<Order[]>([]);
  const [cart, setCart] = useState<OrderItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'catalog' | 'my-orders' | 'admin-products' | 'admin-orders'>('catalog');
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  
  const [editProduct, setEditProduct] = useState<Partial<Product> | null>(null);
  const [newSize, setNewSize] = useState('');
  const [newExtra, setNewExtra] = useState({ name: '', price: 0, requiresDescription: false });
  const [addingProduct, setAddingProduct] = useState<{ 
    product: Product, 
    quantity: number, 
    size: string, 
    comment: string,
    selectedExtras: (ProductExtra & { value?: string })[]
  } | null>(null);
  const [orderNotes, setOrderNotes] = useState('');
  const [modalConfig, setModalConfig] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    type: 'info' | 'success' | 'danger';
    onConfirm: () => void;
  }>({
    isOpen: false,
    title: '',
    message: '',
    type: 'info',
    onConfirm: () => {}
  });

  const isAdmin = user.role_name?.toLowerCase() === 'administrador';
  const canManageOrders = user.can_manage_charges === 1 || isAdmin;

  useEffect(() => {
    fetchData();
    if (canManageOrders && activeTab !== 'admin-orders') {
      api.shop.getAdminOrders().then(setAdminOrders).catch(console.error);
    }
  }, [activeTab]);

  const fetchData = async () => {
    setLoading(true);
    try {
      if (activeTab === 'catalog') {
        const data = await api.shop.getProducts();
        const parsedProducts = data.map((p: any) => ({
          ...p,
          sizes: typeof p.sizes === 'string' ? JSON.parse(p.sizes) : p.sizes,
          extras: typeof p.extras === 'string' ? JSON.parse(p.extras) : (p.extras || []),
          images: typeof p.images === 'string' ? JSON.parse(p.images) : (p.images || [])
        }));
        setProducts(parsedProducts);
      } else if (activeTab === 'my-orders') {
        const data = await api.shop.getOrders();
        setOrders(data);
      } else if (activeTab === 'admin-products' && isAdmin) {
        const data = await api.shop.getAdminProducts();
        const parsedProducts = data.map((p: any) => ({
          ...p,
          sizes: typeof p.sizes === 'string' ? JSON.parse(p.sizes) : p.sizes,
          extras: typeof p.extras === 'string' ? JSON.parse(p.extras) : (p.extras || []),
          images: typeof p.images === 'string' ? JSON.parse(p.images) : (p.images || [])
        }));
        setProducts(parsedProducts);
      } else if (activeTab === 'admin-orders' && canManageOrders) {
        const data = await api.shop.getAdminOrders();
        setAdminOrders(data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const isAvailable = (product: Product) => {
    const now = new Date();
    const today = now.toISOString().split('T')[0];
    
    if (product.status === 'inactive') return false;
    if (product.start_date && today < product.start_date) return false;
    if (product.end_date && today > product.end_date) return false;
    
    return true;
  };

  const handleAddToCart = () => {
    if (!addingProduct) return;
    const { product, quantity, size, comment, selectedExtras } = addingProduct;
    
    // Check for same product, size AND same extras to combine
    const existingIndex = cart.findIndex(item => 
      item.product.id === product.id && 
      item.size === size && 
      JSON.stringify(item.selectedExtras || []) === JSON.stringify(selectedExtras || [])
    );

    if (existingIndex > -1) {
      const newCart = [...cart];
      newCart[existingIndex].quantity += quantity;
      if (comment) newCart[existingIndex].comment = comment;
      setCart(newCart);
    } else {
      setCart([...cart, { 
        product,
        quantity, 
        size: size || undefined,
        comment: comment || undefined,
        selectedExtras: selectedExtras
      }]);
    }
    
    setAddingProduct(null);
    setModalConfig({
      isOpen: true,
      title: 'Afegit!',
      message: `${quantity}x ${product.name} ${size ? `(${size})` : ''} afegit correctament al carret.`,
      type: 'success',
      onConfirm: () => setModalConfig(prev => ({ ...prev, isOpen: false }))
    });
  };

  const removeFromCart = (index: number) => {
    const newCart = [...cart];
    newCart.splice(index, 1);
    setCart(newCart);
  };

  const calculateItemTotal = (item: OrderItem) => {
    const extrasTotal = (item.selectedExtras || []).reduce((sum, extra) => sum + extra.price, 0);
    return (item.product.price + extrasTotal) * item.quantity;
  };

  const cartTotal = cart.reduce((sum, item) => sum + calculateItemTotal(item), 0);

  const handleSubmitOrder = async () => {
    if (cart.length === 0) return;
    try {
      await api.shop.placeOrder({ 
        items: cart, 
        total_amount: cartTotal,
        notes: orderNotes
      });
      setCart([]);
      setOrderNotes('');
      setModalConfig({
        isOpen: true,
        title: t.common.success,
        message: t.shop.orderSuccess,
        type: 'success',
        onConfirm: () => setModalConfig(prev => ({ ...prev, isOpen: false }))
      });
      setActiveTab('my-orders');
    } catch (err: any) {
      setModalConfig({
        isOpen: true,
        title: 'Error',
        message: err.message || 'No s\'ha pogut realitzar la comanda',
        type: 'danger',
        onConfirm: () => setModalConfig(prev => ({ ...prev, isOpen: false }))
      });
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editProduct) return;
    try {
      await api.shop.saveProduct(editProduct);
      setEditProduct(null);
      fetchData();
    } catch (err: any) {
      setModalConfig({
        isOpen: true,
        type: 'danger',
        title: 'Error',
        message: err.message || 'Error en desar el producte',
        onConfirm: () => setModalConfig(prev => ({ ...prev, isOpen: false }))
      });
    }
  };

  const handleDeleteProduct = (id: number) => {
    setModalConfig({
      isOpen: true,
      type: 'danger',
      title: 'Confirmar eliminación',
      message: 'Segur que vols eliminar aquest producte? Aquesta acció no es pot desfer.',
      onConfirm: async () => {
        try {
          await api.shop.deleteProduct(id);
          fetchData();
          setModalConfig(prev => ({ ...prev, isOpen: false }));
        } catch (err: any) {
          setModalConfig({
            isOpen: true,
            type: 'danger',
            title: 'Error',
            message: err.message || 'Error en eliminar el producte',
            onConfirm: () => setModalConfig(prev => ({ ...prev, isOpen: false }))
          });
        }
      }
    });
  };

  const handleVerifyOrder = async (id: number, status: 'approved' | 'rejected') => {
    try {
      await api.shop.verifyOrder(id, status);
      fetchData();
    } catch (err: any) {
      setModalConfig({
        isOpen: true,
        type: 'danger',
        title: 'Error',
        message: err.message || 'Error en verificar la comanda',
        onConfirm: () => setModalConfig(prev => ({ ...prev, isOpen: false }))
      });
    }
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && editProduct) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setEditProduct({ ...editProduct, image: reader.result as string });
      };
      reader.readAsDataURL(file);
    }
  };

  return (
    <div className="space-y-12">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-brand-secondary/10">
        <div>
          <div className="flex items-center gap-2 mb-2">
             <ShoppingBag className="text-brand-primary" size={20} />
             <span className="text-[10px] font-black uppercase tracking-[0.3em] text-brand-secondary/40 italic">Marketplace</span>
          </div>
          <h1 className="text-3xl md:text-4xl font-serif italic text-brand-secondary tracking-tight">
            {t.shop.title}
          </h1>
        </div>

        <nav className="flex flex-wrap gap-2">
          <button 
            onClick={() => setActiveTab('catalog')}
            className={`px-6 py-3 text-[10px] font-black uppercase tracking-widest transition-all ${activeTab === 'catalog' ? 'bg-brand-secondary text-brand-bg' : 'bg-brand-secondary/5 text-brand-secondary/40 hover:bg-brand-secondary/10'}`}
          >
            {t.shop?.catalog || 'Catálogo'}
          </button>
          <button 
            onClick={() => setActiveTab('my-orders')}
            className={`px-6 py-3 text-[10px] font-black uppercase tracking-widest transition-all ${activeTab === 'my-orders' ? 'bg-brand-secondary text-brand-bg' : 'bg-brand-secondary/5 text-brand-secondary/40 hover:bg-brand-secondary/10'}`}
          >
            {t.shop?.myOrders || 'Mis Pedidos'}
          </button>
          {canManageOrders && (
            <button 
              onClick={() => setActiveTab('admin-orders')}
              className={`px-6 py-3 text-[10px] font-black uppercase tracking-widest transition-all relative flex items-center gap-2 ${activeTab === 'admin-orders' ? 'bg-brand-primary text-brand-bg' : 'bg-brand-secondary/5 text-brand-secondary/40 hover:bg-brand-secondary/10'}`}
            >
              {t.shop?.pendingOrders || 'Verificar Pedidos'}
              {adminOrders.length > 0 && activeTab !== 'admin-orders' && (
                <span className="w-2 h-2 bg-brand-primary rounded-full animate-pulse shadow-[0_0_8px_rgba(255,99,33,0.5)]" />
              )}
            </button>
          )}
          {isAdmin && (
            <button 
              onClick={() => setActiveTab('admin-products')}
              className={`px-6 py-3 text-[10px] font-black uppercase tracking-widest transition-all ${activeTab === 'admin-products' ? 'bg-brand-secondary text-brand-bg' : 'bg-brand-secondary/5 text-brand-secondary/40 hover:bg-brand-secondary/10'}`}
            >
              {t.shop?.manageProducts || 'Gestión Productos'}
            </button>
          )}
        </nav>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
        <div className="lg:col-span-8 space-y-8">
          {activeTab === 'catalog' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 text-brand-secondary">
              {products.map(product => (
                <motion.div 
                  layout
                  key={product.id}
                  className={`group bg-brand-bg border border-brand-secondary/10 hover:border-brand-primary/30 transition-all p-6 flex flex-col h-full ${!isAvailable(product) ? 'grayscale opacity-60' : ''}`}
                >
                  <div className="aspect-square bg-brand-secondary/5 mb-6 overflow-hidden border border-brand-secondary/5 relative">
                     {product.image ? (
                       <img src={product.image} alt={product.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700" />
                     ) : (
                       <Package className="absolute inset-0 m-auto text-brand-secondary/10" size={48} />
                     )}
                     {!isAvailable(product) && (
                        <div className="absolute inset-0 bg-brand-secondary/60 backdrop-blur-[2px] flex items-center justify-center">
                           <span className="text-[10px] font-black uppercase tracking-[0.2em] text-white bg-brand-secondary px-4 py-2 border border-white/20 shadow-xl">
                              Fora de Termini
                           </span>
                        </div>
                     )}
                     <div className="absolute top-4 right-4 px-4 py-2 bg-brand-bg/80 backdrop-blur-md border border-brand-secondary/10 text-xs font-mono font-bold text-brand-secondary">
                        {product.price.toFixed(2)}€
                     </div>
                     {product.stock !== null && (
                        <div className="absolute bottom-4 left-4 px-3 py-1 bg-brand-primary text-brand-bg text-[8px] font-bold uppercase tracking-widest">
                           {product.stock} disponibles
                        </div>
                     )}
                  </div>
                  
                  <h3 className="text-2xl font-serif italic mb-2">{product.name}</h3>
                  <p className="text-[11px] text-brand-secondary/60 leading-relaxed mb-6 line-clamp-2 flex-1">{product.description}</p>
                  
                  {product.start_date || product.end_date ? (
                    <div className="mb-4 flex items-center gap-2 text-[9px] font-mono text-brand-secondary/40">
                       <Clock size={10} />
                       <span>{product.start_date || '...'} al {product.end_date || '...'}</span>
                    </div>
                  ) : null}

                  <div className="flex flex-wrap gap-2 mb-8 mt-auto">
                    {isAvailable(product) ? (
                        <button 
                          onClick={() => setAddingProduct({ 
                            product, 
                            quantity: 1, 
                            size: '', 
                            comment: '',
                            selectedExtras: []
                          })}
                          className="w-full py-4 bg-brand-secondary text-brand-bg text-[10px] font-black uppercase tracking-widest flex items-center justify-center gap-3 hover:bg-brand-primary transition-colors mt-auto"
                        >
                           <Plus size={16} />
                           {(product.sizes && product.sizes.length > 0) || (product.extras && product.extras.length > 0) || (product.images && product.images.length > 0) ? (t.shop?.configure || 'Configurar') : (t.shop?.addToCart || 'Afegir al Carret')}
                        </button>
                    ) : (
                      <div className="w-full py-4 bg-brand-secondary/5 text-brand-secondary/20 text-[10px] font-black uppercase tracking-widest flex items-center justify-center gap-3">
                         <XCircle size={16} />
                         No disponible
                      </div>
                    )}
                  </div>
                </motion.div>
              ))}
            </div>
          )}

          {activeTab === 'my-orders' && (
             <div className="space-y-4">
                {orders.map(order => (
                  <div key={order.id} className="bg-brand-bg border border-brand-secondary/10 p-8">
                     <div className="flex items-center justify-between mb-8">
                        <div>
                           <p className="text-[10px] font-black uppercase tracking-widest text-brand-secondary/40 italic leading-none mb-2">Comanda #{order.id}</p>
                           <p className="text-xs font-mono text-brand-secondary/60">{new Date(order.created_at).toLocaleDateString()}</p>
                        </div>
                        <div className={`px-4 py-2 border text-[10px] font-black uppercase tracking-widest ${
                          order.status === 'approved' ? 'border-emerald-500/20 text-emerald-600 bg-emerald-50' : 
                          order.status === 'rejected' ? 'border-rose-500/20 text-rose-600 bg-rose-50' : 
                          'border-amber-500/20 text-amber-600 bg-amber-50'
                        }`}>
                           {order.status}
                        </div>
                     </div>
                     
                     <div className="space-y-4 mb-8">
                        {order.items.map((item, idx) => (
                           <div key={idx} className="flex flex-col py-3 border-b border-brand-secondary/5">
                              <div className="flex items-center justify-between font-serif italic text-lg">
                                 <span className="text-brand-secondary">{item.quantity}x {item.product.name} {item.size && <span className="text-xs font-mono not-italic text-brand-secondary/40 ml-2">[{item.size}]</span>}</span>
                                 <span className="text-brand-secondary/60">
                                   {((item.product.price + (item.selectedExtras || []).reduce((s, e) => s + e.price, 0)) * item.quantity).toFixed(2)}€
                                 </span>
                              </div>
                              {item.selectedExtras && item.selectedExtras.length > 0 && (
                                <div className="flex flex-wrap gap-2 mt-2">
                                  {item.selectedExtras.map((ex, i) => (
                                    <span key={i} className="text-[9px] font-mono bg-brand-primary/10 text-brand-primary px-2 py-0.5 rounded-sm">
                                      + {ex.name} ({ex.price.toFixed(2)}€)
                                      {ex.value && <span className="text-brand-secondary/60 ml-2 italic">"{ex.value}"</span>}
                                    </span>
                                  ))}
                                </div>
                              )}
                           </div>
                        ))}
                     </div>
                     
                     <div className="flex justify-end text-xl font-serif">
                        <span className="italic mr-4">Total:</span>
                        <span className="font-bold underline decoration-brand-primary decoration-2 underline-offset-4">{order.total_amount.toFixed(2)}€</span>
                     </div>
                  </div>
                ))}
             </div>
          )}

          {activeTab === 'admin-products' && (
            <div className="space-y-8">
              <button 
                onClick={() => setEditProduct({ name: '', description: '', price: 0, sizes: [], status: 'active', image: '' })}
                className="w-full h-16 border-2 border-dashed border-brand-secondary/10 text-brand-secondary/40 hover:border-brand-primary hover:text-brand-primary transition-all flex items-center justify-center gap-3 text-xs font-bold uppercase tracking-widest"
              >
                <Plus size={20} />
                {t.shop.addProduct}
              </button>

              <div className="grid grid-cols-1 gap-4">
                {products.map(product => (
                  <div key={product.id} className="bg-brand-bg border border-brand-secondary/10 p-6 flex items-center justify-between">
                    <div className="flex items-center gap-6">
                      <div className="w-16 h-16 bg-brand-secondary/5 border border-brand-secondary/10 overflow-hidden flex items-center justify-center">
                        {product.image ? <img src={product.image} className="w-full h-full object-cover" /> : <Package size={24} className="text-brand-secondary/10" />}
                      </div>
                      <div>
                        <h4 className="font-serif italic text-xl">{product.name}</h4>
                        <p className="text-[10px] font-mono text-brand-secondary/40">{product.price.toFixed(2)}€ • {product.status}</p>
                      </div>
                    </div>
                    <div className="flex gap-2">
                       <button onClick={() => setEditProduct(product)} className="p-3 border border-brand-secondary/10 hover:bg-brand-secondary hover:text-brand-bg transition-all">
                          <Settings2 size={16} />
                       </button>
                       <button onClick={() => handleDeleteProduct(product.id)} className="p-3 border border-brand-secondary/10 hover:bg-rose-500 hover:text-white hover:border-rose-500 transition-all text-rose-500">
                          <Trash2 size={16} />
                       </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'admin-orders' && (
            <div className="space-y-6">
              {adminOrders.map(order => (
                <div key={order.id} className="bg-brand-bg border border-brand-secondary/10 p-8">
                   <div className="flex items-center justify-between mb-8">
                      <div className="flex items-center gap-4">
                         <div className="w-12 h-12 bg-brand-primary text-brand-bg flex items-center justify-center">
                            <ShoppingCart size={20} />
                         </div>
                         <div>
                            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-primary italic leading-none mb-2">Comanda #{order.id}</p>
                            <p className="font-serif italic text-2xl leading-none text-brand-secondary">{order.user_name}</p>
                         </div>
                      </div>
                      <p className="text-xs font-mono text-brand-secondary/40 italic">{new Date(order.created_at).toLocaleString()}</p>
                   </div>

                   <div className="space-y-4 mb-8 bg-brand-secondary/[0.02] p-6 border-y border-brand-secondary/5">
                      {order.items.map((item, idx) => (
                          <div key={idx} className="border-b border-brand-secondary/5 last:border-0 py-4">
                            <div className="flex items-center justify-between font-serif italic text-lg opacity-80">
                               <span>{item.quantity}x {item.product.name} {item.size && <span className="text-[10px] not-italic font-mono text-brand-secondary/40">[{item.size}]</span>}</span>
                               <span>{((item.product.price + (item.selectedExtras || []).reduce((s, e) => s + e.price, 0)) * item.quantity).toFixed(2)}€</span>
                            </div>
                            {item.selectedExtras && item.selectedExtras.length > 0 && (
                               <div className="flex flex-wrap gap-2 mt-2">
                                  {item.selectedExtras.map((ex, i) => (
                                    <span key={i} className="text-[9px] font-mono bg-brand-primary/10 text-brand-primary px-2 py-0.5 rounded-sm border border-brand-primary/20">
                                      {ex.name} (+{ex.price.toFixed(2)}€)
                                      {ex.value && <span className="text-brand-secondary/60 ml-2 italic">: {ex.value}</span>}
                                    </span>
                                  ))}
                               </div>
                            )}
                            {item.comment && (
                               <p className="text-[10px] font-serif italic text-brand-secondary/40 mt-1">Nota: {item.comment}</p>
                            )}
                          </div>
                       ))}
                       {order.notes && (
                          <div className="mt-6 p-4 bg-brand-primary/5 border border-brand-primary/10 italic text-[11px] text-brand-secondary">
                             <p className="font-black uppercase text-[8px] tracking-widest text-brand-primary mb-2">Comentari General:</p>
                             {order.notes}
                          </div>
                       )}
                       <div className="pt-4 border-t border-brand-secondary/10 flex justify-between items-end font-serif">
                         <span className="text-xl italic">Total Rebut:</span>
                         <span className="text-3xl font-bold underline decoration-brand-primary decoration-4 underline-offset-8">{order.total_amount.toFixed(2)}€</span>
                      </div>
                   </div>

                   <div className="grid grid-cols-2 gap-4">
                      <button 
                        onClick={() => handleVerifyOrder(order.id, 'approved')}
                        className="h-16 border-2 border-emerald-500/20 text-emerald-600 font-black text-[10px] uppercase tracking-widest hover:bg-emerald-500 hover:text-white hover:border-emerald-500 transition-all flex items-center justify-center gap-3"
                      >
                         <CheckCircle2 size={16} />
                         {t.shop.approveOrder}
                      </button>
                      <button 
                        onClick={() => handleVerifyOrder(order.id, 'rejected')}
                        className="h-16 border-2 border-rose-500/20 text-rose-600 font-black text-[10px] uppercase tracking-widest hover:bg-rose-500 hover:text-white hover:border-rose-500 transition-all flex items-center justify-center gap-3"
                      >
                         <XCircle size={16} />
                         {t.shop.rejectOrder}
                      </button>
                   </div>
                </div>
              ))}
              {adminOrders.length === 0 && (
                <div className="h-64 border-2 border-dashed border-brand-secondary/10 flex flex-col items-center justify-center gap-4 text-brand-secondary/20 italic">
                   <Clock size={48} />
                   <p className="text-sm">No hi ha comandes pendents</p>
                </div>
              )}
            </div>
          )}
        </div>

        <aside className="lg:col-span-4 space-y-8">
           <div className="bg-brand-secondary text-brand-bg p-8 flex flex-col min-h-[600px] shadow-2xl relative overflow-hidden">
              <div className="absolute top-0 right-0 p-12 opacity-5 pointer-events-none">
                 <ShoppingCart size={200} />
              </div>
              
              <div className="relative z-10 flex flex-col h-full">
                <div className="flex items-center gap-4 mb-10 pb-6 border-b border-white/10">
                   <div className="w-12 h-12 border border-white/20 flex items-center justify-center text-brand-primary">
                      <ShoppingCart size={24} />
                   </div>
                   <h2 className="text-3xl font-serif italic text-white leading-none">{t.shop.cart}</h2>
                </div>

                <div className="flex-1 space-y-6 overflow-y-auto max-h-[400px] pr-2 custom-scrollbar">
                  {cart.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-white/20 gap-4 mt-20 italic">
                       <ShoppingBag size={48} />
                       <p className="text-[10px] font-black uppercase tracking-widest">{t.shop.emptyCart}</p>
                    </div>
                  ) : (
                    cart.map((item, idx) => (
                      <div key={idx} className="flex flex-col gap-1 group pb-4 border-b border-white/5 last:border-0">
                         <div className="flex items-center justify-between">
                            <p className="font-serif italic text-lg leading-tight">{item.product.name}</p>
                            <button onClick={() => removeFromCart(idx)} className="p-1 hover:text-rose-500 transition-colors opacity-40 group-hover:opacity-100">
                               <Trash2 size={14} />
                            </button>
                         </div>
                         <div className="flex items-center gap-3">
                            <span className="text-[10px] font-mono text-brand-primary font-bold">{item.quantity}x {item.product.price.toFixed(2)}€</span>
                            {item.size && <span className="text-[9px] font-mono font-bold text-white/40 uppercase tracking-tighter">[{item.size}]</span>}
                         </div>
                         {item.selectedExtras && item.selectedExtras.length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-1">
                               {item.selectedExtras.map((ex, i) => (
                                 <span key={i} className="text-[8px] font-mono text-white/30 truncate">
                                   + {ex.name} ({ex.price.toFixed(2)}€)
                                   {ex.value && <span className="italic ml-1">[{ex.value}]</span>}
                                 </span>
                               ))}
                            </div>
                         )}
                         {item.comment && (
                            <p className="text-[9px] font-serif italic text-white/40 leading-tight mt-1">{item.comment}</p>
                         )}
                      </div>
                    ))
                  )}
                </div>

                {cart.length > 0 && (
                  <div className="mt-auto pt-10 border-t border-white/10 space-y-6">
                     <div className="group">
                        <label className="text-[8px] font-bold uppercase text-white/40 tracking-widest italic mb-2 block">Comentaris de la Comanda</label>
                        <textarea 
                          className="w-full bg-white/5 border border-white/10 p-3 outline-none focus:border-brand-primary text-[10px] font-serif italic min-h-[60px]"
                          placeholder="Ex: Entrega en mà, notes especials..."
                          value={orderNotes}
                          onChange={e => setOrderNotes(e.target.value)}
                        />
                     </div>
                     <div className="flex justify-between items-end font-serif">
                        <span className="text-xs uppercase tracking-widest text-white/40 mb-1">Total a Pagar</span>
                        <span className="text-4xl font-bold text-brand-primary underline underline-offset-8 decoration-white/10">
                          {cartTotal.toFixed(2)}€
                        </span>
                     </div>
                     <button 
                       onClick={handleSubmitOrder}
                       className="w-full h-20 bg-brand-primary text-brand-bg text-[11px] font-black uppercase tracking-[0.3em] flex items-center justify-center gap-4 hover:scale-[1.02] active:scale-95 transition-all shadow-xl"
                     >
                        {t.shop.confirmOrder}
                        <ChevronRight size={16} />
                     </button>
                  </div>
                )}
              </div>
           </div>

           {/* Order Status Legend or Information */}
           <div className="bg-brand-surface border border-brand-secondary/10 p-8 italic text-brand-secondary/60">
              <p className="text-[10px] font-black uppercase tracking-widest text-brand-primary mb-4 leading-none">Informació Importat</p>
              <p className="text-[11px] leading-relaxed">
                Totes les comandes estan subjectes a verificació. Una vegada aprovada, l'import apareixerà als teus càrrecs de la quota i es considerarà un ingrés de la Falla.
              </p>
           </div>
        </aside>
      </div>

      {/* Product Edit Modal */}
      <AnimatePresence>
        {editProduct && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
             <motion.div 
               initial={{ opacity: 0 }}
               animate={{ opacity: 1 }}
               exit={{ opacity: 0 }}
               onClick={() => setEditProduct(null)}
               className="absolute inset-0 bg-brand-secondary/90 backdrop-blur-sm" 
             />
             <motion.div 
               initial={{ opacity: 0, scale: 0.95, y: 20 }}
               animate={{ opacity: 1, scale: 1, y: 0 }}
               exit={{ opacity: 0, scale: 0.95, y: 20 }}
               className="relative w-full max-w-2xl bg-brand-bg p-12 border border-brand-secondary/20 shadow-2xl overflow-y-auto max-h-[90vh]"
             >
                <h3 className="text-4xl font-serif italic mb-10 text-brand-secondary">{editProduct.id ? 'Editar Producte' : 'Nou Producte'}</h3>
                <form onSubmit={handleSaveProduct} className="space-y-8">
                   <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-start">
                      <div className="relative aspect-square bg-brand-secondary/5 border border-brand-secondary/10 flex items-center justify-center overflow-hidden group">
                         {editProduct.image ? (
                           <img src={editProduct.image} className="w-full h-full object-cover" />
                         ) : (
                           <Camera size={48} className="text-brand-secondary/10" />
                         )}
                         <label className="absolute inset-0 bg-brand-secondary/60 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-all cursor-pointer text-white text-[10px] font-black uppercase tracking-widest">
                            Canviar Principal
                            <input type="file" className="hidden" accept="image/*" onChange={handleImageChange} />
                         </label>
                      </div>
                      
                      <div className="space-y-6">
                        <div className="space-y-4 mb-6">
                           <label className="text-[8px] font-bold uppercase text-brand-secondary/40 tracking-widest italic leading-none block">Galeria d'Imatges (Angles addicionals)</label>
                           <div className="grid grid-cols-4 gap-2">
                              {editProduct.images?.map((img, idx) => (
                                <div key={idx} className="relative aspect-square bg-brand-secondary/5 border border-brand-secondary/10 group overflow-hidden">
                                   <img src={img} className="w-full h-full object-cover" />
                                   <button 
                                     type="button"
                                     onClick={() => setEditProduct({...editProduct, images: editProduct.images?.filter((_, i) => i !== idx)})}
                                     className="absolute inset-0 bg-rose-500/80 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-all text-white"
                                   >
                                      <Trash2 size={14} />
                                   </button>
                                </div>
                              ))}
                              {(editProduct.images?.length || 0) < 4 && (
                                <label className="aspect-square bg-brand-secondary/2 border border-brand-secondary/5 border-dashed flex items-center justify-center cursor-pointer hover:bg-brand-primary/5 hover:border-brand-primary/20 transition-all text-brand-secondary/20 hover:text-brand-primary">
                                   <Plus size={20} />
                                   <input 
                                     type="file" 
                                     className="hidden" 
                                     accept="image/*" 
                                     onChange={async (e) => {
                                       const file = e.target.files?.[0];
                                       if (file) {
                                         const reader = new FileReader();
                                         reader.onloadend = () => {
                                           setEditProduct({
                                             ...editProduct,
                                             images: [...(editProduct.images || []), reader.result as string]
                                           });
                                         };
                                         reader.readAsDataURL(file);
                                       }
                                     }} 
                                   />
                                </label>
                              )}
                           </div>
                        </div>

                        <div className="group">
                          <label className="text-[8px] font-bold uppercase text-brand-secondary/40 tracking-widest italic leading-none">Nom del Producte</label>
                          <input 
                            required
                            className="w-full bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary py-2 font-serif italic text-xl"
                            value={editProduct.name}
                            onChange={e => setEditProduct({...editProduct, name: e.target.value})}
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                           <div className="group">
                              <label className="text-[8px] font-bold uppercase text-brand-secondary/40 tracking-widest italic leading-none">Preu (€)</label>
                              <input 
                                required
                                type="number"
                                step="0.01"
                                className="w-full bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary py-2 font-mono text-sm"
                                value={editProduct.price}
                                onChange={e => setEditProduct({...editProduct, price: parseFloat(e.target.value)})}
                              />
                           </div>
                           <div className="group">
                              <label className="text-[8px] font-bold uppercase text-brand-secondary/40 tracking-widest italic leading-none">Estat</label>
                              <select 
                                className="w-full bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary py-2 text-[10px] font-bold uppercase tracking-widest appearance-none h-[41px]"
                                value={editProduct.status}
                                onChange={e => setEditProduct({...editProduct, status: e.target.value as 'active' | 'inactive'})}
                              >
                                 <option value="active">Actiu</option>
                                 <option value="inactive">Inactiu</option>
                              </select>
                           </div>
                        </div>
                      </div>
                   </div>

                   <div className="group">
                      <label className="text-[8px] font-bold uppercase text-brand-secondary/40 tracking-widest italic leading-none">Descripció</label>
                      <textarea 
                        className="w-full bg-transparent border border-brand-secondary/10 p-4 outline-none focus:border-brand-primary text-xs font-serif italic min-h-[100px] mt-2"
                        value={editProduct.description}
                        onChange={e => setEditProduct({...editProduct, description: e.target.value})}
                      />
                   </div>

                   <div className="group">
                      <label className="text-[8px] font-bold uppercase text-brand-secondary/40 tracking-widest italic mb-4 block">Gestió de Talles</label>
                      <div className="flex gap-4 mb-4">
                         <input 
                           className="flex-1 bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary py-2 text-[10px] font-bold uppercase tracking-widest"
                           value={newSize}
                           placeholder="Afegir talla (ex: XL)..."
                           onChange={e => setNewSize(e.target.value)}
                           onKeyDown={e => {
                             if (e.key === 'Enter') {
                               e.preventDefault();
                               if (newSize.trim() && !editProduct.sizes?.includes(newSize.trim())) {
                                 setEditProduct({...editProduct, sizes: [...(editProduct.sizes || []), newSize.trim()]});
                                 setNewSize('');
                               }
                             }
                           }}
                         />
                         <button 
                           type="button"
                           onClick={() => {
                             if (newSize.trim() && !editProduct.sizes?.includes(newSize.trim())) {
                               setEditProduct({...editProduct, sizes: [...(editProduct.sizes || []), newSize.trim()]});
                               setNewSize('');
                             }
                           }}
                           className="px-6 py-2 bg-brand-secondary text-brand-bg text-[10px] font-black uppercase tracking-widest"
                         >
                            Afegir
                         </button>
                      </div>
                      <div className="flex flex-wrap gap-2">
                         {editProduct.sizes?.map((size, idx) => (
                           <span key={idx} className="flex items-center gap-2 px-3 py-1 bg-brand-secondary/5 border border-brand-secondary/10 text-[9px] font-bold uppercase tracking-widest">
                              {size}
                              <button 
                                type="button"
                                onClick={() => setEditProduct({...editProduct, sizes: editProduct.sizes?.filter(s => s !== size)})}
                                className="text-rose-500 hover:text-rose-700"
                              >
                                 <X size={10} />
                              </button>
                           </span>
                         ))}
                         {(!editProduct.sizes || editProduct.sizes.length === 0) && (
                           <p className="text-[9px] italic text-brand-secondary/40">No hi ha talles definides.</p>
                         )}
                      </div>
                   </div>

                   <div className="group">
                      <label className="text-[8px] font-bold uppercase text-brand-secondary/40 tracking-widest italic mb-4 block">Gestió d'Extras</label>
                      <div className="flex gap-4 mb-4">
                         <div className="flex-1 space-y-2">
                           <input 
                              className="w-full bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary py-2 text-[10px] font-bold uppercase tracking-widest"
                              value={newExtra.name}
                              placeholder="Nom de l'extra (ex: Bordado)..."
                              onChange={e => setNewExtra({...newExtra, name: e.target.value})}
                           />
                           <input 
                              type="number"
                              step="0.01"
                              className="w-full bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary py-2 text-[10px] font-mono"
                              value={newExtra.price || ''}
                              placeholder="Cost extra (€)..."
                              onChange={e => setNewExtra({...newExtra, price: parseFloat(e.target.value) || 0})}
                           />
                           <label className="flex items-center gap-2 cursor-pointer pt-1">
                              <input 
                                 type="checkbox"
                                 checked={newExtra.requiresDescription}
                                 onChange={e => setNewExtra({...newExtra, requiresDescription: e.target.checked})}
                                 className="accent-brand-primary"
                              />
                              <span className="text-[9px] font-bold uppercase text-brand-secondary/60">Requereix Descripció</span>
                           </label>
                         </div>
                         <button 
                           type="button"
                           onClick={() => {
                             if (newExtra.name.trim()) {
                               setEditProduct({
                                 ...editProduct, 
                                 extras: [...(editProduct.extras || []), { ...newExtra, name: newExtra.name.trim() }]
                               });
                               setNewExtra({ name: '', price: 0, requiresDescription: false });
                             }
                           }}
                           className="px-6 h-[41px] self-end bg-brand-secondary text-brand-bg text-[10px] font-black uppercase tracking-widest"
                         >
                            Afegir
                         </button>
                      </div>
                      <div className="flex flex-wrap gap-2">
                         {editProduct.extras?.map((extra, idx) => (
                           <span key={idx} className="flex items-center gap-2 px-3 py-1 bg-brand-primary/5 border border-brand-primary/10 text-[9px] font-bold uppercase tracking-widest">
                              {extra.name} (+{extra.price.toFixed(2)}€) 
                              {extra.requiresDescription && <span className="text-[7px] text-brand-primary ml-1">[+DESC]</span>}
                              <button 
                                type="button"
                                onClick={() => setEditProduct({...editProduct, extras: editProduct.extras?.filter((_, i) => i !== idx)})}
                                className="text-rose-500 hover:text-rose-700"
                              >
                                 <X size={10} />
                              </button>
                           </span>
                         ))}
                         {(!editProduct.extras || editProduct.extras.length === 0) && (
                           <p className="text-[9px] italic text-brand-secondary/40">No hi ha extras definits.</p>
                         )}
                      </div>
                   </div>

                   <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className="group">
                         <label className="text-[8px] font-bold uppercase text-brand-secondary/40 tracking-widest italic leading-none">Stock Disponible</label>
                         <input 
                           type="number"
                           className="w-full bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary py-2 font-mono text-sm"
                           value={editProduct.stock || ''}
                           placeholder="Unitats (Buit = Infinit)"
                           onChange={e => setEditProduct({...editProduct, stock: e.target.value ? parseInt(e.target.value) : null})}
                         />
                      </div>
                      <div className="group">
                         <label className="text-[8px] font-bold uppercase text-brand-secondary/40 tracking-widest italic leading-none">Data Inici</label>
                         <input 
                           type="date"
                           className="w-full bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary py-2 font-mono text-xs"
                           value={editProduct.start_date || ''}
                           onChange={e => setEditProduct({...editProduct, start_date: e.target.value || null})}
                         />
                      </div>
                      <div className="group">
                         <label className="text-[8px] font-bold uppercase text-brand-secondary/40 tracking-widest italic leading-none">Data Fi</label>
                         <input 
                           type="date"
                           className="w-full bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary py-2 font-mono text-xs"
                           value={editProduct.end_date || ''}
                           onChange={e => setEditProduct({...editProduct, end_date: e.target.value || null})}
                         />
                      </div>
                   </div>

                   <div className="flex gap-4 pt-4">
                      <button type="submit" className="flex-1 h-16 bg-brand-primary text-brand-bg text-[10px] font-black uppercase tracking-widest hover:opacity-90">
                         Desar Producte
                      </button>
                      <button onClick={() => setEditProduct(null)} className="flex-1 h-16 bg-brand-secondary/5 text-brand-secondary/40 text-[10px] font-black uppercase tracking-widest hover:bg-brand-secondary/10">
                         Cancel·lar
                      </button>
                   </div>
                </form>
             </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Product selection Modal for quantity/talla */}
      <AnimatePresence>
        {addingProduct && (
          <div className="fixed inset-0 z-[110] grid place-items-center overflow-y-auto bg-brand-secondary/40 backdrop-blur-sm p-4">
             <motion.div 
               initial={{ opacity: 0, scale: 0.9 }}
               animate={{ opacity: 1, scale: 1 }}
               exit={{ opacity: 0, scale: 0.9 }}
               className="bg-brand-bg max-w-lg w-full border border-brand-secondary/10 p-8 md:p-12 shadow-2xl relative my-auto"
             >
               <button 
                 onClick={() => setAddingProduct(null)}
                 className="absolute top-8 right-8 text-brand-secondary/40 hover:text-brand-primary transition-colors"
               >
                  <X size={20} />
               </button>

               <div className="flex flex-col md:flex-row gap-8 mb-12">
                  <div className="w-full md:w-48 aspect-square bg-brand-secondary/5 border border-brand-secondary/5 relative overflow-hidden">
                     {addingProduct.product.image ? (
                        <img 
                          src={activeImageIndex === 0 ? (addingProduct.product.image || '') : (addingProduct.product.images?.[activeImageIndex - 1] || '')} 
                          alt={addingProduct.product.name}
                          className="w-full h-full object-cover"
                        />
                     ) : (
                        <Package className="absolute inset-0 m-auto text-brand-secondary/10" size={40} />
                     )}
                   </div>
                   
                   {/* Galeria d'imatges al modal */}
                   {(addingProduct.product.images?.length || 0) > 0 && (
                      <div className="flex flex-row md:flex-col gap-2 mt-4 md:mt-0 md:max-h-48 overflow-auto">
                         <button 
                           type="button"
                           onClick={() => setActiveImageIndex(0)}
                           className={`w-12 h-12 shrink-0 border transition-all ${activeImageIndex === 0 ? 'border-brand-primary p-0.5' : 'border-transparent opacity-50'}`}
                         >
                            <img src={addingProduct.product.image || ''} className="w-full h-full object-cover" />
                         </button>
                         {addingProduct.product.images?.map((img, idx) => (
                            <button 
                              key={idx}
                              type="button"
                              onClick={() => setActiveImageIndex(idx + 1)}
                              className={`w-12 h-12 shrink-0 border transition-all ${activeImageIndex === idx + 1 ? 'border-brand-primary p-0.5' : 'border-transparent opacity-50'}`}
                            >
                               <img src={img} className="w-full h-full object-cover" />
                            </button>
                         ))}
                      </div>
                   )}

                   <div className="flex-1 text-center md:text-left">
                     <h2 className="text-2xl font-serif italic mb-2">{addingProduct.product.name}</h2>
                     <p className="text-[10px] font-mono text-brand-primary font-bold uppercase tracking-widest mb-4">
                        {addingProduct.product.price.toFixed(2)}€
                     </p>
                     <p className="text-xs text-brand-secondary/60 leading-relaxed italic line-clamp-3">
                        {addingProduct.product.description}
                     </p>
                  </div>
               </div>

               <div className="space-y-8">
                  {addingProduct.product.extras && addingProduct.product.extras.length > 0 && (
                     <div className="group">
                        <label className="text-[8px] font-bold uppercase text-brand-secondary/40 tracking-widest italic leading-none mb-3 block">Complements (Extras)</label>
                        <div className="grid grid-cols-1 gap-2">
                           {addingProduct.product.extras.map((extra, idx) => {
                              const isSelected = addingProduct.selectedExtras.some(e => e.name === extra.name);
                              return (
                                <React.Fragment key={idx}>
                                  <button 
                                    onClick={() => {
                                    if (isSelected) {
                                      setAddingProduct({
                                        ...addingProduct,
                                        selectedExtras: addingProduct.selectedExtras.filter(e => e.name !== extra.name)
                                      });
                                    } else {
                                      setAddingProduct({
                                        ...addingProduct,
                                        selectedExtras: [...addingProduct.selectedExtras, extra]
                                      });
                                    }
                                  }}
                                  className={`flex items-center justify-between p-3 border transition-all ${
                                    isSelected 
                                      ? 'bg-brand-primary/5 border-brand-primary text-brand-secondary' 
                                      : 'border-brand-secondary/10 text-brand-secondary/60 hover:border-brand-primary/30'
                                  }`}
                                >
                                   <div className="flex items-center gap-3 text-[10px] font-serif italic" id={`extra-${idx}`}>
                                      <div className={`w-3 h-3 border ${isSelected ? 'bg-brand-primary border-brand-primary' : 'border-brand-secondary/20'}`} />
                                      {extra.name}
                                   </div>
                                   <span className="text-[9px] font-mono font-bold">+{extra.price.toFixed(2)}€</span>
                                </button>
                                {isSelected && extra.requiresDescription && (
                                  <div className="px-3 pb-3 mt-[-8px]">
                                    <input 
                                      className="w-full bg-brand-primary/5 border border-brand-primary/20 rounded-none px-3 py-2 text-[10px] font-serif italic outline-none focus:border-brand-primary transition-all"
                                      placeholder={`Indica els detalls per a "${extra.name}"...`}
                                      value={addingProduct.selectedExtras.find(e => e.name === extra.name)?.value || ''}
                                      onChange={(e) => {
                                        setAddingProduct({
                                          ...addingProduct,
                                          selectedExtras: addingProduct.selectedExtras.map(ex => 
                                            ex.name === extra.name ? { ...ex, value: e.target.value } : ex
                                          )
                                        });
                                      }}
                                    />
                                  </div>
                                )}
                                </React.Fragment>
                             );
                          })}
                        </div>
                     </div>
                  )}

                  {addingProduct.product.sizes && addingProduct.product.sizes.length > 0 && (
                     <div className="group">
                        <label className="text-[8px] font-bold uppercase text-brand-secondary/40 tracking-widest italic leading-none mb-3 block">Selecciona Talla</label>
                        <div className="flex flex-wrap gap-2 justify-center md:justify-start">
                           {addingProduct.product.sizes.map(size => (
                              <button 
                                key={size}
                                onClick={() => setAddingProduct({...addingProduct, size})}
                                className={`px-4 py-2 text-[9px] font-bold uppercase tracking-widest transition-all border ${
                                  addingProduct.size === size 
                                    ? 'bg-brand-primary text-brand-bg border-brand-primary' 
                                    : 'border-brand-secondary/10 text-brand-secondary/60 hover:border-brand-primary'
                                }`}
                              >
                                 {size}
                              </button>
                           ))}
                        </div>
                     </div>
                  )}

                  <div className="grid grid-cols-2 gap-8">
                     <div className="group">
                        <label className="text-[8px] font-bold uppercase text-brand-secondary/40 tracking-widest italic leading-none mb-3 block">Quantitat</label>
                        <div className="flex items-center gap-4">
                           <button 
                             onClick={() => setAddingProduct({...addingProduct, quantity: Math.max(1, addingProduct.quantity - 1)})}
                             className="w-10 h-10 border border-brand-secondary/10 flex items-center justify-center text-brand-secondary/40 hover:border-brand-primary hover:text-brand-primary transition-all"
                           >
                              <Minus size={16} />
                           </button>
                           <span className="text-xl font-serif italic w-8 text-center">{addingProduct.quantity}</span>
                           <button 
                             onClick={() => setAddingProduct({...addingProduct, quantity: addingProduct.quantity + 1})}
                             className="w-10 h-10 border border-brand-secondary/10 flex items-center justify-center text-brand-secondary/40 hover:border-brand-primary hover:text-brand-primary transition-all"
                           >
                              <Plus size={16} />
                           </button>
                        </div>
                     </div>
                     <div className="group text-right">
                        <label className="text-[8px] font-bold uppercase text-brand-secondary/40 tracking-widest italic leading-none mb-3 block">Total Artícul</label>
                        <p className="text-2xl font-serif">
                          {((addingProduct.product.price + addingProduct.selectedExtras.reduce((s, e) => s + e.price, 0)) * addingProduct.quantity).toFixed(2)}€
                        </p>
                     </div>
                  </div>

                  <div className="group">
                     <label className="text-[8px] font-bold uppercase text-brand-secondary/40 tracking-widest italic leading-none mb-3 block">Observacions (Opcional)</label>
                     <textarea 
                       className="w-full bg-transparent border-b border-brand-secondary/10 py-2 outline-none focus:border-brand-primary text-xs font-serif italic min-h-[40px] block"
                       placeholder="Detalla talla específica o requeriments..."
                       value={addingProduct.comment}
                       onChange={e => setAddingProduct({...addingProduct, comment: e.target.value})}
                     />
                  </div>

                  <button 
                    onClick={handleAddToCart}
                    disabled={addingProduct.product.sizes && addingProduct.product.sizes.length > 0 && !addingProduct.size}
                    className={`w-full py-6 text-brand-bg text-[10px] font-black uppercase tracking-[0.3em] transition-all flex items-center justify-center gap-4 ${
                      addingProduct.product.sizes && addingProduct.product.sizes.length > 0 && !addingProduct.size
                        ? 'bg-brand-secondary/20 cursor-not-allowed'
                        : 'bg-brand-primary hover:opacity-90'
                    }`}
                  >
                     {addingProduct.product.sizes && addingProduct.product.sizes.length > 0 && !addingProduct.size 
                        ? 'Selecciona una Talla' 
                        : 'Afegir a la Cesta'}
                     <ShoppingCart size={16} />
                  </button>
               </div>
             </motion.div>
          </div>
        )}
      </AnimatePresence>

      <Modal 
        {...modalConfig} 
        onClose={() => setModalConfig(prev => ({ ...prev, isOpen: false }))} 
      />
    </div>
  );
}
