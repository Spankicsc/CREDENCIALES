import { X, Check, User } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import type { Student, Template } from "@shared/schema";

interface PreviewModalProps {
  student: (Student & { template?: Template }) | null;
  isOpen: boolean;
  onClose: () => void;
}

export default function PreviewModal({ student, isOpen, onClose }: PreviewModalProps) {
  if (!student) return null;

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Vista Previa de Credencial</DialogTitle>
        </DialogHeader>
        
        <div className="p-6">
          <div className="bg-gray-100 rounded-lg p-8 text-center">
            {/* Mock credential preview */}
            <div className="bg-white rounded-lg shadow-lg p-6 max-w-sm mx-auto">
              <div className="text-center mb-4">
                <h4 className="text-lg font-bold text-gray-900 mb-2">ESCUELA PRIMARIA</h4>
                <div className="w-24 h-24 bg-gray-200 rounded-full mx-auto mb-4 flex items-center justify-center">
                  <User className="text-gray-400 h-12 w-12" />
                </div>
                <h5 className="text-xl font-semibold text-gray-900">{student.name}</h5>
                <p className="text-gray-600">{student.grade}</p>
                <p className="text-sm text-gray-500 mt-2">Foto: {student.photoNumber}</p>
              </div>
              <div className="text-xs text-gray-400 text-center">
                Ciclo Escolar 2024-2025
              </div>
              {student.template && (
                <div className="mt-4 text-xs text-gray-500">
                  Plantilla: {student.template.name}
                </div>
              )}
            </div>
          </div>
          
          <div className="mt-6 flex justify-end space-x-3">
            <Button variant="outline" onClick={onClose}>
              <X className="mr-2 h-4 w-4" />
              Cerrar
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
