import { useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, Send, RefreshCw, Image as ImageIcon } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface CredentialItem {
  row: number;
  imageUrl: string;
  studentName: string;
  isHorizontalesTab?: boolean;
  // Regular structure fields
  columnB?: string;
  columnC?: string;
  columnD?: string;
  columnE?: string;
  columnF?: string;
  columnG?: string;
  columnH?: string;
  // Horizontales tab fields
  nombre?: string;
  puesto?: string;
  matricula?: string;
  lugarFecha?: string;
  numeroFoto?: string;
}

type TemplateType = 'credencialesx8' | 'infantilesx6' | 'infantilesx12' | 'horizontales' | 'partes-traseras';

export default function CredentialsDashboard() {
  const [credentials, setCredentials] = useState<CredentialItem[]>([]);
  const [selectedCredentials, setSelectedCredentials] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [templateType, setTemplateType] = useState<TemplateType>('credencialesx8');
  
  // Clear all data when component first mounts
  useEffect(() => {
    const clearAllDataOnMount = async () => {
      try {
        console.log('Clearing all data on credentials dashboard load');
        
        // Clear students
        await fetch("/api/students/clear-all", {
          method: "POST",
          headers: { "Content-Type": "application/json" }
        });
        
        // Clear credentials cache
        await fetch("/api/credentials/clear-cache", {
          method: "POST",
          headers: { "Content-Type": "application/json" }
        });
        
        console.log('All data cleared on dashboard mount');
      } catch (error) {
        console.error('Failed to clear data on mount:', error);
      }
    };
    
    clearAllDataOnMount();
  }, []); // Run only once on mount
  
  const handleTemplateTypeChange = async (value: TemplateType) => {
    console.log('Template type changed to:', value);
    setTemplateType(value);
    // Immediately clear all state when template type changes
    setCredentials([]);
    setSelectedCredentials(new Set());
    setLoading(false);
    setSending(false);
    
    // Clear server cache when template type changes
    try {
      await fetch("/api/credentials/clear-cache", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        }
      });
      console.log('Server cache cleared for template type change');
    } catch (error) {
      console.error('Failed to clear server cache:', error);
    }
  };
  const [useHorizontalesTab, setUseHorizontalesTab] = useState(false);
  const { toast } = useToast();

  const loadCredentials = async () => {
    setLoading(true);
    try {
      if (templateType === 'partes-traseras') {
        // Load uploaded templates instead of Google Sheets data
        const response = await fetch("/api/templates");
        
        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const templates = await response.json();
        
        // Convert templates to credential format
        const templatesAsCredentials = templates.map((template: any, index: number) => ({
          row: index + 1,
          imageUrl: template.imgbbUrl || template.filename, // Use ImgBB URL or filename as fallback
          downloadUrl: template.imgbbUrl, // Use ImgBB URL for webhook
          studentName: template.name,
          isHorizontalesTab: false,
          columnB: template.name,
          columnC: '',
          columnD: '',
          columnE: '',
          columnF: template.orientation || 'horizontal',
          columnG: '',
          columnH: '',
          templateId: template.id
        }));
        
        setCredentials(templatesAsCredentials);
        setUseHorizontalesTab(false);
        setSelectedCredentials(new Set());
        
        toast({
          title: "Partes traseras cargadas",
          description: `Se cargaron ${templatesAsCredentials.length} partes traseras.`
        });
      } else {
        // Use the first tab (gid=0) which is publicly accessible
        const sheetsUrl = "https://docs.google.com/spreadsheets/d/1j3Hd8CjSCjiyOMRhRH4v6J7leWQBZKzZ5igst9UPFqU/edit?gid=0#gid=0";

        const response = await fetch("/api/credentials/load", {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            sheetsUrl: sheetsUrl,
            templateType: templateType
          })
        });
        
        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const data = await response.json();
        setCredentials(data.credentials || []);
        setUseHorizontalesTab(false); // Always false since we removed horizontales option
        setSelectedCredentials(new Set()); // Clear selection when loading new template
        
        toast({
          title: "Credenciales cargadas",
          description: `Se encontraron ${data.credentials?.length || 0} credenciales de ${templateType}.`
        });
      }
    } catch (error) {
      console.error("Error loading credentials:", error);
      toast({
        title: "Error",
        description: "No se pudieron cargar las credenciales. Verifica que la hoja esté accesible.",
        variant: "destructive"
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSelectAll = () => {
    if (selectedCredentials.size === credentials.length) {
      // If all are selected, deselect all
      setSelectedCredentials(new Set());
    } else {
      // Select all
      setSelectedCredentials(new Set(credentials.map(c => c.row)));
    }
  };

  const handleCredentialSelect = (row: number, checked: boolean) => {
    const newSelected = new Set(selectedCredentials);
    
    if (checked) {
      newSelected.add(row);
    } else {
      newSelected.delete(row);
    }
    
    setSelectedCredentials(newSelected);
  };

  const handleSendSelected = async () => {
    if (selectedCredentials.size === 0) {
      toast({
        title: "Error",
        description: "Selecciona al menos una credencial para enviar.",
        variant: "destructive"
      });
      return;
    }

    setSending(true);
    try {
      const selectedCredentialsData = credentials.filter(cred => 
        selectedCredentials.has(cred.row)
      );

      const response = await fetch("/api/credentials/send-selected", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          credentials: selectedCredentialsData,
          webhookUrl: "https://hook.us1.make.com/y7r4g2iaevr4jxs0c1s08t3w4jgfyoul",
          templateType: templateType,
          useHorizontalesTab: useHorizontalesTab
        })
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      
      const description = templateType === 'credencialesx8' 
        ? `Se enviaron ${selectedCredentials.size} credenciales diferentes al webhook.`
        : `Se envió 1 credencial repetida ${templateType === 'infantilesx6' ? '6' : '12'} veces al webhook.`;
      
      toast({
        title: "Credenciales enviadas",
        description: description
      });
      
      setSelectedCredentials(new Set());
    } catch (error) {
      console.error("Error sending credentials:", error);
      toast({
        title: "Error",
        description: "No se pudieron enviar las credenciales.",
        variant: "destructive"
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="mb-8">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center">
            <ImageIcon className="mr-2 text-primary" />
            Dashboard de Credenciales
          </CardTitle>
          <CardDescription>
            Visualiza y selecciona las credenciales completadas para enviar
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="mb-6 p-4 bg-blue-50 rounded-lg border border-blue-200">
            <h4 className="font-medium text-blue-900 mb-3">Tipos de Credenciales Disponibles:</h4>
            <div className="text-sm text-blue-700 space-y-2">
              <div><strong>📋 Credenciales X8:</strong> Credenciales usando pestaña "Credencialesx8"</div>
              <div><strong>👶 Infantiles X6/X12:</strong> Credenciales infantiles con repetición automática</div>
              <div><strong>🎨 Partes Traseras:</strong> Envía plantillas previamente subidas usando formato CredencialesX8</div>
            </div>
          </div>
          
          <div className="flex flex-col space-y-4 mb-6">
            <div className="bg-white p-4 rounded-lg border-2 border-gray-200">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <label className="text-sm font-medium text-gray-700">Selecciona el tipo de credencial:</label>
                  <Select value={templateType} onValueChange={handleTemplateTypeChange}>
                    <SelectTrigger className="w-72 h-10 text-left">
                      <SelectValue placeholder="Seleccionar plantilla" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="credencialesx8">📋 Credenciales X8</SelectItem>
                      <SelectItem value="infantilesx6">👶 Infantiles X6</SelectItem>
                      <SelectItem value="infantilesx12">👶 Infantiles X12</SelectItem>
                      <SelectItem value="partes-traseras">🎨 Partes Traseras</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <Badge variant="secondary" className="ml-4">
                  {templateType === 'credencialesx8' ? '📋 Credenciales X8' :
                   templateType === 'infantilesx6' ? '👶 Infantiles X6' :
                   templateType === 'infantilesx12' ? '👶 Infantiles X12' :
                   '🎨 Partes Traseras'}
                </Badge>
              </div>
            </div>
            
            <div className="flex justify-between items-center">
              <div className="flex items-center space-x-4">
                <Button
                  onClick={loadCredentials}
                  disabled={loading}
                  variant="outline"
                >
                  {loading ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <RefreshCw className="mr-2 h-4 w-4" />
                  )}
                  Cargar Credenciales
                </Button>
                <Badge variant="outline">
                  {credentials.length} credenciales disponibles
                </Badge>
              </div>
              <div className="flex items-center space-x-4">
                <Badge variant={selectedCredentials.size > 0 ? "default" : "outline"}>
                  {selectedCredentials.size} seleccionadas
                </Badge>
                <Button
                  onClick={handleSelectAll}
                  disabled={credentials.length === 0}
                  variant="outline"
                  size="sm"
                >
                  {selectedCredentials.size === credentials.length ? "Deseleccionar Todo" : "Seleccionar Todo"}
                </Button>
                <Button
                  onClick={handleSendSelected}
                  disabled={sending || selectedCredentials.size === 0}
                  className="bg-green-600 hover:bg-green-700"
                >
                  {sending ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="mr-2 h-4 w-4" />
                  )}
                  Enviar Seleccionadas
                </Button>
              </div>
            </div>
          </div>

          {credentials.length === 0 && !loading && (
            <div className="text-center py-8 text-gray-500">
              <ImageIcon className="mx-auto h-12 w-12 mb-4 text-gray-400" />
              <p>No hay credenciales cargadas</p>
              <p className="text-sm">Haz clic en "Cargar Credenciales" para comenzar</p>
              <div className="mt-4 p-4 bg-yellow-50 rounded-lg border border-yellow-200">
                <p className="text-sm text-yellow-800">
                  <strong>⚠️ Nota:</strong> Si no cargan las imágenes, verifica que tu Google Sheet esté configurado como público:
                </p>
                <p className="text-xs text-yellow-700 mt-2">
                  Google Sheet → Compartir → "Cualquier persona con el enlace puede ver"
                </p>
              </div>
            </div>
          )}



          {credentials.length > 0 && templateType === 'credencialesx8' && !useHorizontalesTab && (
            <div className="mb-4 p-4 bg-green-50 rounded-lg border border-green-200">
              <h4 className="font-medium text-green-900 mb-2">Información sobre CredencialesX8:</h4>
              <p className="text-sm text-green-700">
                Para las plantillas CredencialesX8, la orientación se obtiene de la columna F del Google Sheets. Esta información se incluye en el webhook como "orientacion".
              </p>
            </div>
          )}
          
          {credentials.length > 0 && (templateType === 'infantilesx6' || templateType === 'infantilesx12') && (
            <div className="mb-4 p-4 bg-blue-50 rounded-lg border border-blue-200">
              <h4 className="font-medium text-blue-900 mb-2">Nota sobre plantillas infantiles:</h4>
              <p className="text-sm text-blue-700">
                Para las plantillas infantiles, solo selecciona UNA imagen. Esta imagen se repetirá {templateType === 'infantilesx6' ? '6' : '12'} veces en el webhook para crear múltiples copias de la misma credencial.
              </p>
            </div>
          )}

          {credentials.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {credentials.map((credential) => (
                <Card 
                  key={credential.row} 
                  className={`cursor-pointer transition-all ${
                    selectedCredentials.has(credential.row) 
                      ? 'ring-2 ring-blue-500 bg-blue-50' 
                      : 'hover:shadow-md'
                  }`}
                  onClick={() => handleCredentialSelect(credential.row, !selectedCredentials.has(credential.row))}
                >
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between mb-3">
                      <Badge variant="outline" className="text-xs max-w-32 truncate">
                        {credential.studentName}
                      </Badge>
                      <Checkbox
                        checked={selectedCredentials.has(credential.row)}
                        onChange={() => {}}
                        className="pointer-events-none"
                      />
                    </div>
                    
                    <div className="aspect-square bg-gray-100 rounded-lg mb-3 overflow-hidden">
                      {credential.imageUrl ? (
                        <img
                          src={credential.imageUrl}
                          alt={`Credencial de ${credential.studentName}`}
                          className="w-full h-full object-cover"
                          onError={(e) => {
                            (e.target as HTMLImageElement).src = 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMjAwIiBoZWlnaHQ9IjIwMCIgdmlld0JveD0iMCAwIDIwMCAyMDAiIGZpbGw9Im5vbmUiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+CjxyZWN0IHdpZHRoPSIyMDAiIGhlaWdodD0iMjAwIiBmaWxsPSIjRjNGNEY2Ii8+CjxwYXRoIGQ9Ik0xMDAgNzBWMTMwTTcwIDEwMEgxMzAiIHN0cm9rZT0iIzlDQTNBRiIgc3Ryb2tlLXdpZHRoPSIyIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz4KPC9zdmc+';
                          }}
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-gray-400">
                          <div className="text-center">
                            <div className="text-2xl mb-2">📷</div>
                            <div className="text-xs">Sin imagen</div>
                          </div>
                        </div>
                      )}
                    </div>
                    
                    <div className="space-y-1 text-xs text-gray-600">
                      {credential.columnB && (
                        <div className="truncate">
                          <span className="font-medium">B:</span> {credential.columnB}
                        </div>
                      )}
                      {credential.columnC && (
                        <div className="truncate">
                          <span className="font-medium">C:</span> {credential.columnC}
                        </div>
                      )}
                      {credential.columnD && (
                        <div className="truncate">
                          <span className="font-medium">D:</span> {credential.columnD}
                        </div>
                      )}
                      {templateType === 'credencialesx8' && credential.columnF && (
                        <div className="truncate">
                          <span className="font-medium">Orientación:</span> {credential.columnF}
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </section>
  );
}