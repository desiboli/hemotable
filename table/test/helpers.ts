export const ids = (table: any): string => table.getRowModel().rows.map((row: any) => row.id).join(' ')
export const numbered = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `row ${i}`, age: i }))
export const values = (...list: Array<unknown>) => list.map((v) => ({ v }))
export const settle = () => new Promise((resolve) => setTimeout(resolve))
export const people = [
  { name: 'Smith', age: 40, address: { city: 'Oslo' } },
  { name: 'åberg', age: 25, address: { city: 'Bergen' } },
  { name: 'adams', age: 40, address: { city: 'Rome' } },
]
export const columns: Array<any> = [
  { accessorKey: 'name' },
  { accessorKey: 'age' },
  { accessorKey: 'address.city' },
  { id: 'initial', accessorFn: (person: any) => person.name[0] },
]
