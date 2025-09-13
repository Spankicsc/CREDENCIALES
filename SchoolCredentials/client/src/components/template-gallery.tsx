import { Images, Trash2, Eye } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { formatDate } from "@/lib/utils";
import { useState } from "react";
import type { Template } from "@shared/schema";

export default function TemplateGallery() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [selectedTemplate, setSelectedTemplate] = useState<Template | null>(null);
  const [showPreview, setShowPreview] = useState(false);

  const { data: templates, isLoading } = useQuery<Template[]>({
    queryKey: ["/api/templates"],
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      await apiRequest("DELETE", `/api/templates/${id}`);
    },
    onSuccess: () => {
      toast({
        title: "Plantilla eliminada",
        description: "La plantilla ha sido eliminada exitosamente.",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/templates"] });
    },
    onError: () => {
      toast({
        title: "Error al eliminar plantilla",
        description: "Hubo un problema al eliminar la plantilla.",
        variant: "destructive",
      });
    },
  });

  const handleDelete = (id: number) => {
    if (window.confirm("¿Estás seguro de que quieres eliminar esta plantilla?")) {
      deleteMutation.mutate(id);
    }
  };

  const handlePreview = (template: Template) => {
    setSelectedTemplate(template);
    setShowPreview(true);
  };

  if (isLoading) {
    return (
      <section className="mb-8">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center">
              <Images className="mr-2 text-primary" />
              Plantillas Guardadas
            </CardTitle>
            <CardDescription>Gestiona tus plantillas existentes</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {Array.from({ length: 3 }).map((_, index) => (
                <div key={index} className="bg-gray-50 rounded-lg p-4 border animate-pulse">
                  <div className="w-full h-32 bg-gray-200 rounded-md mb-3"></div>
                  <div className="h-4 bg-gray-200 rounded mb-2"></div>
                  <div className="h-3 bg-gray-200 rounded mb-3"></div>
                  <div className="h-8 bg-gray-200 rounded"></div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </section>
    );
  }

  return (
    <section className="mb-8">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center">
            <Images className="mr-2 text-primary" />
            Plantillas Guardadas
          </CardTitle>
          <CardDescription>Gestiona tus plantillas existentes</CardDescription>
        </CardHeader>
        <CardContent>
          {!templates || templates.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              <Images className="mx-auto h-12 w-12 text-gray-300 mb-4" />
              <p>No hay plantillas guardadas</p>
              <p className="text-sm">Sube tu primera plantilla para comenzar</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {templates.map((template) => (
                <div key={template.id} className="bg-gray-50 rounded-lg p-4 border hover:shadow-md transition-shadow">
                  <div 
                    className="cursor-pointer"
                    onClick={() => handlePreview(template)}
                  >
                    <img
                      src={`/api/templates/${template.id}/image`}
                      alt={template.name}
                      className="w-full h-48 object-contain rounded-md mb-3 bg-white border"
                    />
                  </div>
                  <h3 className="font-medium text-gray-900 mb-2">{template.name}</h3>
                  <div className="flex flex-col gap-1 mb-3">
                    <p className="text-xs text-gray-500">
                      Subida {formatDate(new Date(template.uploadedAt))}
                    </p>
                    <p className="text-xs text-blue-600 font-medium">
                      Orientación: {template.orientation === 'horizontal' ? 'Horizontal' : 'Vertical'}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className="flex-1"
                      onClick={() => handlePreview(template)}
                    >
                      <Eye className="mr-1 h-4 w-4" />
                      Ver
                    </Button>
                    <Button
                      variant="destructive"
                      size="sm"
                      className="flex-1"
                      onClick={() => handleDelete(template.id)}
                      disabled={deleteMutation.isPending}
                    >
                      <Trash2 className="mr-1 h-4 w-4" />
                      Eliminar
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Preview Modal */}
      <Dialog open={showPreview} onOpenChange={setShowPreview}>
        <DialogContent className="max-w-4xl max-h-[90vh]">
          <DialogHeader>
            <DialogTitle>
              {selectedTemplate?.name}
            </DialogTitle>
          </DialogHeader>
          <div className="flex justify-center p-4">
            {selectedTemplate && (
              <img
                src={`/api/templates/${selectedTemplate.id}/image`}
                alt={selectedTemplate.name}
                className="max-w-full max-h-[70vh] object-contain rounded-lg shadow-lg"
              />
            )}
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
