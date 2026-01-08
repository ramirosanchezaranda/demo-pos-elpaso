import { useEffect, useState } from 'react';
import { db } from '../db';
import { listProductosPaginated } from '../services/dataProvider';

/**
 * Componente de diagnóstico para verificar carga de productos desde DexieDB
 * Usar temporalmente para detectar problemas
 */
export default function DiagnosticoProductos() {
  const [estado, setEstado] = useState('Iniciando...');
  const [productos, setProductos] = useState([]);
  const [error, setError] = useState(null);

  useEffect(() => {
    const diagnosticar = async () => {
      try {
        setEstado('🔍 Verificando DexieDB...');
        
        // Paso 1: Verificar base de datos
        console.log('✓ DexieDB:', db ? 'Configurado' : 'No configurado');
        
        if (!db) {
          throw new Error('❌ Base de datos DexieDB no inicializada');
        }
        
        setEstado('✓ Base de datos OK');
        
        // Paso 2: Verificar conexión a base de datos local
        setEstado('🔍 Leyendo datos locales...');
        const localData = await db.productos.limit(1).toArray();
        
        console.log('✓ Datos locales:', localData);
        setEstado('✓ Base de datos local accesible');
        
        // Paso 3: Contar productos en base de datos local
        setEstado('🔍 Contando productos locales...');
        const allProductos = await db.productos.toArray();
        
        console.log('✓ Total de productos en BD local:', allProductos.length);
        setEstado(`✓ Total en BD: ${allProductos.length} productos`);
        
        // Paso 4: Cargar con dataProvider (1000 productos)
        setEstado('🔍 Cargando 1000 productos con dataProvider...');
        const { items } = await listProductosPaginated(1, 1000);
        console.log('✓ Productos cargados:', items);
        
        setProductos(items || []);
        setEstado(`✅ ÉXITO: ${items?.length || 0} productos cargados de 1000 solicitados`);
        
      } catch (err) {
        console.error('❌ Error en diagnóstico:', err);
        setError(err.message);
        setEstado('❌ Error en diagnóstico');
      }
    };
    
    diagnosticar();
  }, []);

  return (
    <div className="p-8 max-w-4xl mx-auto">
      <h1 className="text-3xl font-bold mb-4">🔧 Diagnóstico de Productos</h1>
      
      <div className="bg-blue-50 border-l-4 border-blue-500 p-4 mb-4">
        <p className="font-mono text-sm">{estado}</p>
      </div>
      
      {error && (
        <div className="bg-red-50 border-l-4 border-red-500 p-4 mb-4">
          <h3 className="font-bold text-red-800">Error Detectado:</h3>
          <pre className="text-sm mt-2 text-red-700">{error}</pre>
        </div>
      )}
      
      {productos.length > 0 && (
        <div className="bg-green-50 border-l-4 border-green-500 p-4">
          <h3 className="font-bold text-green-800 mb-2">
            ✅ Productos Cargados: {productos.length}
          </h3>
          <ul className="text-sm space-y-1">
            {productos.map((p) => (
              <li key={p.id} className="font-mono">
                ID: {p.id} - {p.nombre}
              </li>
            ))}
          </ul>
        </div>
      )}
      
      <div className="mt-6 p-4 bg-gray-50 rounded">
        <h3 className="font-bold mb-2">📋 Información de Configuración:</h3>
        <ul className="text-sm space-y-1 font-mono">
          <li>Base de Datos: DexieDB (Local IndexedDB)</li>
          <li>Estado: ✓ Migrado de Supabase a DexieDB</li>
        </ul>
      </div>
      
      <div className="mt-4 text-sm text-gray-600">
        <p>💡 Tip: Abre la consola del navegador (F12) para ver más detalles</p>
      </div>
    </div>
  );
}
