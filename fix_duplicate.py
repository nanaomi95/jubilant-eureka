p=r"C:\Users\USER\Desktop\新增資料夾\app.js"
s=open(p,"r",encoding="utf-8").read()
s=s.replace("let draft=null;\n", "").replace("let draft=null;\r\n", "")
open(p,"w",encoding="utf-8",newline="").write(s)
print(s.count("let draft=null"))
