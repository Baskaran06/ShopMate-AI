import React, { useState } from 'react';
import { ArrowRight, Check, GitCompareArrows, Heart, Package, Plus, Search, Sparkles, X } from 'lucide-react';

const art = {
  Headphones: 0,
  'Wireless Headphones': 0,
  Laptop: 1,
  'Smart Watch': 2,
  Smartphone: 3,
  Keyboard: 4,
  Mouse: 5,
  'Wireless Optical Mouse': 5,
  Monitor: 6,
  Tablet: 7,
  'External HDD': 8,
  'Portable Bluetooth Speaker': 9,
  'Running Shoes': 10,
  'Everyday Backpack': 11,
  'Stainless Steel Bottle': 12,
  'Cotton Crew T-Shirt': 13,
  'LED Desk Lamp': 14,
  'Ceramic Coffee Mug Set': 15,
  'Fitness Yoga Mat': 16,
  'USB Drive': 17,
};
const format = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
});
export const money = (amount) => format.format(amount);
export const productLabel = (p) => (p.description?.length <= 23 ? p.description : p.name);

export function Photo({ item }) {
  const i = art[item.name];
  if (!Number.isInteger(i))
    return (
      <div className="photo unknown">
        <Package size={40} />
      </div>
    );
  const pos = (i % 3) * 50 + '% ' + (Math.floor(i / 3) % 3) * 50 + '%';
  return (
    <div className={'photo shade-' + (i % 4)}>
      <div className={i < 9 ? 'tech' : 'goods'} style={{ backgroundPosition: pos }} />
    </div>
  );
}

function Save({ item, shop, text }) {
  const saved = shop.saved.includes(item.id);
  const label = saved ? 'Remove from saved' : 'Save item';
  return (
    <button
      className={(text ? 'secondary' : 'save') + (saved ? ' saved' : '')}
      aria-label={label + ' · ' + item.name}
      aria-pressed={saved}
      title={label}
      onClick={() => shop.toggleSave(item.id)}
    >
      <Heart size={17} fill={saved ? 'currentColor' : 'none'} />
      {text && (saved ? 'Saved' : 'Save')}
    </button>
  );
}

export function Cards({ items, shop, select = false }) {
  return (
    <div className="cards">
      {items.map((item) => {
        const added = shop.compare.includes(item.id);
        return (
          <article className="product" key={item.id}>
            <button className="open-item" onClick={() => shop.inspect(item)}>
              <Photo item={item} />
              <span className="product-title">{productLabel(item)}</span>
              <strong>{money(item.price)}</strong>
              {item.quantity < 1 && <small>Out of stock</small>}
            </button>
            <Save item={item} shop={shop} />
            {select && (
              <button
                className={'select-item ' + (added ? 'selected' : '')}
                onClick={() => shop.toggleCompare(item.id)}
                disabled={!added && shop.compare.length >= 3}
              >
                {added ? <Check /> : <Plus />}
                {added ? 'Selected' : 'Compare'}
              </button>
            )}
          </article>
        );
      })}
    </div>
  );
}

export function Featured({ shop }) {
  const order = [0, 1, 2, 3, 10, 11, 9];
  const rank = (p) => (order.indexOf(art[p.name]) < 0 ? 99 : order.indexOf(art[p.name]));
  const items = shop.items
    .filter((p) => p.quantity > 0)
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, 4);
  if (!items.length) return null;
  return (
    <section className="featured">
      <div className="section-head">
        <h2>
          <Sparkles className="blue" size={20} />
          Featured picks
        </h2>
        <button className="link" onClick={() => shop.go('Explore products')}>
          View all <ArrowRight size={16} />
        </button>
      </div>
      <Cards items={items} shop={shop} />
    </section>
  );
}

export function Details({ item, shop }) {
  const added = shop.compare.includes(item.id);
  return (
    <div className="details">
      <Photo item={item} />
      <div className="section-head">
        <span>{item.category}</span>
        <span>{item.quantity ? item.quantity + ' in stock' : 'Out of stock'}</span>
      </div>
      <h2>{item.name}</h2>
      <p>{item.description}</p>
      <strong>{money(item.price)}</strong>
      <div className="row">
        <Save item={item} shop={shop} text />
        <button
          className="secondary"
          onClick={() => {
            if (!added) shop.toggleCompare(item.id);
            shop.go('Compare');
          }}
        >
          <GitCompareArrows />
          {added || shop.compare.length >= 3 ? 'View comparison' : 'Compare'}
        </button>
      </div>
      <button className="primary" onClick={() => shop.askAbout([item])}>
        <Sparkles />
        Ask about this product
      </button>
      <small>Images are illustrative. Check the listed specifications.</small>
    </div>
  );
}

export function Catalog({ view, shop }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [order, setOrder] = useState('');
  const comparing = view === 'Compare';
  const selected = shop.items.filter((item) => shop.compare.includes(item.id));
  const items = shop.items.filter(
    (p) =>
      (view !== 'Saved items' || shop.saved.includes(p.id)) &&
      (!category || category === p.category) &&
      [p.name, p.description, p.category].join(' ').toLowerCase().includes(query.trim().toLowerCase()),
  );
  if (order) items.sort((a, b) => (order === 'low' ? a.price - b.price : b.price - a.price));
  return (
    <section className="catalog">
      <h1>{view}</h1>
      {comparing && (
        <>
          <div className="section-head">
            <p>Choose 2 or 3 products to compare.</p>
            <button
              className="primary"
              disabled={selected.length < 2}
              onClick={() => shop.askAbout(selected)}
            >
              <Sparkles />
              Ask ShopMate
            </button>
          </div>
          {!!selected.length && (
            <div className="comparison">
              {selected.map((p) => (
                <article key={p.id}>
                  <button
                    className="icon"
                    aria-label={'Remove ' + p.name}
                    onClick={() => shop.toggleCompare(p.id)}
                  >
                    <X />
                  </button>
                  <Photo item={p} />
                  <h3>{p.name}</h3>
                  <strong>{money(p.price)}</strong>
                  <span>{p.quantity ? p.quantity + ' in stock' : 'Out of stock'}</span>
                  <p>{p.description}</p>
                </article>
              ))}
            </div>
          )}
        </>
      )}
      <div className="filters">
        <label>
          <Search />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search products"
            aria-label="Search products"
          />
        </label>
        <select aria-label="Filter category" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All categories</option>
          {shop.categories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <select aria-label="Sort by price" value={order} onChange={(e) => setOrder(e.target.value)}>
          <option value="">Sort by price</option>
          <option value="low">Lowest first</option>
          <option value="high">Highest first</option>
        </select>
      </div>
      <Cards items={items} shop={shop} select={comparing} />
      {!items.length && (
        <div className="empty">
          {view === 'Saved items' && !shop.saved.length ? (
            <>
              <Heart />
              <h2>No saved items yet</h2>
              <p>Tap the heart on a product to keep it here.</p>
              <button className="link" onClick={() => shop.go('Explore products')}>
                Explore products <ArrowRight />
              </button>
            </>
          ) : (
            <p>No matching products. Try a different search or category.</p>
          )}
        </div>
      )}
    </section>
  );
}
