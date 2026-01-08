import React from 'react';
import { cn } from '../../lib/utils';
import { TooltipWrapper } from './Tooltip';
import { Filter } from 'lucide-react';

/**
 * Selector de categoría mejorado
 */
export const CategoryFilter = ({ 
  value, 
  onChange, 
  categorias, 
  showAllOption = true, 
  className = "",
  tooltip = "Filtra productos por categoría"
}) => (
  <TooltipWrapper content={tooltip} side="bottom">
    <div className={cn("relative", className)}>
      <Filter className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn(
          "w-full pl-10 pr-8 py-2.5 text-sm rounded-lg appearance-none cursor-pointer",
          "border border-input bg-background",
          "focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:border-transparent",
          "transition-all duration-200",
          "hover:border-ring/50",
          value !== "todas" && "border-primary/50 bg-primary/5"
        )}
        aria-label="Filtrar por categoría"
      >
        {showAllOption && <option value="todas">📋 Todas las categorías</option>}
        {categorias.map(cat => (
          <option key={cat} value={cat}>{cat}</option>
        ))}
      </select>
      
      {/* Flecha custom */}
      <div className="absolute right-3 top-1/2 transform -translate-y-1/2 pointer-events-none">
        <svg className="w-4 h-4 text-muted-foreground" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </div>
    </div>
  </TooltipWrapper>
);

